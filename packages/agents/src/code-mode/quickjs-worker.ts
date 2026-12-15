/**
 * The worker `isolation: 'worker'` starts, one per run. It runs the script with the in-process
 * runner and turns each `api` call into a `call` message the host answers with `settle`.
 */
import { isMainThread, parentPort } from 'node:worker_threads'

import type { CodeModeApi } from './code-mode.js'
import { CodeModeSandboxError } from './quickjs-contract.js'
import { inProcessRunner } from './quickjs-sandbox.js'
import type { FromWorker, ToWorker } from './quickjs-worker-protocol.js'

/**
 * Answer run requests arriving on `port`: run each script, forward its api calls, report the outcome.
 * The module calls it on its own parent port when it is loaded as a worker.
 */
export function serveQuickJsRuns(port: {
  postMessage(message: unknown): void
  on(event: 'message', listener: (message: unknown) => void): unknown
}): void {
  const calls = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >()
  const run = new AbortController()
  let nextCallId = 0

  function send(message: FromWorker): void {
    port.postMessage(message)
  }

  function apiFor(names: readonly string[]): CodeModeApi {
    const api: CodeModeApi = {}
    for (const name of names) {
      api[name] = (input, options) =>
        new Promise((resolve, reject) => {
          nextCallId += 1
          const id = nextCallId
          calls.set(id, { resolve, reject })
          options?.signal?.addEventListener(
            'abort',
            () => {
              send({ type: 'cancel-call', id })
            },
            { once: true },
          )
          send({ type: 'call', id, name, input })
        })
    }
    return api
  }

  async function serve(message: Extract<ToWorker, { type: 'run' }>): Promise<void> {
    try {
      const result = await inProcessRunner(message.limits)(message.code, apiFor(message.names), {
        signal: run.signal,
      })
      send({ type: 'done', ok: true, ...result })
    } catch (error) {
      let failure: CodeModeSandboxError
      if (error instanceof CodeModeSandboxError) failure = error
      else {
        const reason = error instanceof Error ? error.message : String(error)
        failure = new CodeModeSandboxError('worker_failed', reason)
      }
      send({ type: 'done', ok: false, code: failure.code, reason: failure.reason })
    }
  }

  port.on('message', (received: unknown) => {
    // Only the host side of this module's protocol posts to this port.
    const message = received as ToWorker
    if (message.type === 'run') {
      void serve(message)
      return
    }
    if (message.type === 'abort') {
      run.abort()
      return
    }
    const call = calls.get(message.id)
    if (call === undefined) return
    calls.delete(message.id)
    if (message.ok) call.resolve(message.value)
    else call.reject(new Error(message.message))
  })
}

if (!isMainThread && parentPort !== null) serveQuickJsRuns(parentPort)
