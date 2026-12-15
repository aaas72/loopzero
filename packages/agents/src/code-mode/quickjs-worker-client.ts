/**
 * The host side of `isolation: 'worker'`: one `node:worker_threads` worker per run. The worker's own
 * interrupt handler ends a script at its deadline; a worker that does not answer in time (a script
 * that spins while a cancellation waits in its message queue) is terminated, which no script can
 * resist.
 */
import { existsSync } from 'node:fs'
import { Worker } from 'node:worker_threads'

import type { CodeModeApi } from './code-mode.js'
import {
  CodeModeSandboxError,
  type QuickJsLimits,
  type QuickJsRunResult,
} from './quickjs-contract.js'
import type { FromWorker, ToWorker } from './quickjs-worker-protocol.js'

/** How long the host waits past the deadline, or after a cancellation, before terminating the worker. */
const WORKER_GRACE_MS = 500

/**
 * The worker's own heap. QuickJS allocates inside WASM memory, bounded by `memoryLimitBytes`; this
 * bounds the JavaScript around it.
 */
const WORKER_RESOURCE_LIMITS = { maxOldGenerationSizeMb: 64, maxYoungGenerationSizeMb: 16 }

/**
 * The built worker. From `dist/` it sits beside this module; from the sources (the package's own
 * tests) it is the one the last build wrote, so build before running those tests.
 */
function workerFile(): URL {
  const besideThisModule = new URL('./code-mode-quickjs-worker.js', import.meta.url)
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- a URL built from this module's own location
  if (existsSync(besideThisModule)) return besideThisModule
  const built = new URL('../../dist/code-mode-quickjs-worker.js', import.meta.url)
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- a URL built from this module's own location
  if (existsSync(built)) return built
  throw new CodeModeSandboxError(
    'worker_failed',
    `the worker file was not found at ${besideThisModule.pathname} or ${built.pathname}; build loopzero-agents`,
  )
}

export function runInWorker(
  limits: QuickJsLimits,
  code: string,
  api: CodeModeApi,
  signal: AbortSignal | undefined,
): Promise<QuickJsRunResult> {
  if (signal?.aborted === true) {
    return Promise.reject(
      new CodeModeSandboxError('cancelled', "the run's signal aborted before it started"),
    )
  }
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerFile(), { resourceLimits: WORKER_RESOURCE_LIMITS })
    const hostCalls = new Map<number, AbortController>()
    const timers: ReturnType<typeof setTimeout>[] = []
    let finished = false

    const post = (message: ToWorker): void => {
      if (!finished) worker.postMessage(message)
    }
    const finish = (settle: () => void): void => {
      if (finished) return
      finished = true
      for (const timer of timers) clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      for (const controller of hostCalls.values()) controller.abort()
      void worker.terminate()
      settle()
    }
    const fail = (failure: CodeModeSandboxError): void => {
      finish(() => {
        reject(failure)
      })
    }
    function onAbort(): void {
      post({ type: 'abort' })
      timers.push(
        setTimeout(() => {
          fail(new CodeModeSandboxError('cancelled', "the run's signal aborted"))
        }, WORKER_GRACE_MS),
      )
    }

    const answer = (id: number, name: string, input: unknown): void => {
      if (!Object.hasOwn(api, name)) {
        post({ type: 'settle', id, ok: false, message: `api.${name} is not a declared tool` })
        return
      }
      const controller = new AbortController()
      hostCalls.set(id, controller)
      const call = api[name]
      void Promise.resolve()
        .then(() => call(input, { signal: controller.signal }))
        .then(
          (value) => {
            post({ type: 'settle', id, ok: true, value })
          },
          (error: unknown) => {
            const message = error instanceof Error ? error.message : String(error)
            post({ type: 'settle', id, ok: false, message })
          },
        )
        .catch((error: unknown) => {
          // A value the worker cannot receive (a function, a class instance): the script gets an error.
          const message = error instanceof Error ? error.message : String(error)
          post({
            type: 'settle',
            id,
            ok: false,
            message: `the tool result cannot cross to the worker: ${message}`,
          })
        })
        .finally(() => hostCalls.delete(id))
    }

    worker.on('message', (message: FromWorker) => {
      if (message.type === 'call') answer(message.id, message.name, message.input)
      else if (message.type === 'cancel-call') hostCalls.get(message.id)?.abort()
      else if (message.ok) {
        const { value, logs, logsTruncated } = message
        finish(() => {
          resolve({ value, logs, logsTruncated })
        })
      } else fail(new CodeModeSandboxError(message.code, message.reason))
    })
    worker.on('error', (error: Error & { code?: string }) => {
      fail(
        error.code === 'ERR_WORKER_OUT_OF_MEMORY'
          ? new CodeModeSandboxError('memory_limit', 'the worker ran out of heap')
          : new CodeModeSandboxError('worker_failed', error.message),
      )
    })
    worker.on('exit', (exitCode) => {
      fail(
        new CodeModeSandboxError(
          'worker_failed',
          `the worker exited with code ${exitCode} before the run ended`,
        ),
      )
    })

    timers.push(
      setTimeout(() => {
        fail(new CodeModeSandboxError('timeout', 'the script ran past its deadline'))
      }, limits.timeoutMs + WORKER_GRACE_MS),
    )
    signal?.addEventListener('abort', onAbort, { once: true })
    post({ type: 'run', code, names: Object.keys(api), limits })
  })
}
