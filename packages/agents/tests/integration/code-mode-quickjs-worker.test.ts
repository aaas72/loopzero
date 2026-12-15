/**
 * The QuickJS sandbox with `isolation: 'worker'`: the script runs on a worker thread, so a script
 * that never yields cannot stall the host, and its api calls still cross into host tools. The worker
 * is the built one (`dist/code-mode-quickjs-worker.js`): build the package before this suite.
 */
import { describe, expect, it } from 'vitest'

import { createCodeMode } from '../../src/code-mode-entry.js'
import { CodeModeSandboxError, createQuickJsSandbox } from '../../src/code-mode-quickjs-entry.js'

async function failureOf(run: Promise<unknown>): Promise<CodeModeSandboxError> {
  const error = await run.then(
    () => undefined,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(CodeModeSandboxError)
  return error as CodeModeSandboxError
}

describe('code mode in a worker', () => {
  it('worker isolation keeps the host event loop responsive while a script spins', async () => {
    const sandbox = createQuickJsSandbox({ isolation: 'worker', timeoutMs: 1_500 })
    let hostTicks = 0
    const ticker = setInterval(() => {
      hostTicks += 1
    }, 50)

    const failure = await failureOf(sandbox.run('while (true) {}', {})).finally(() => {
      clearInterval(ticker)
    })

    expect(failure.code).toBe('timeout')
    // 1.5 s at one tick per 50 ms is about 30 ticks; a blocked event loop gives 0.
    expect(hostTicks).toBeGreaterThan(10)
  })

  it('answers api calls from the host tools', async () => {
    const sandbox = createQuickJsSandbox({ isolation: 'worker' })
    const api = {
      add: async (input: unknown) => {
        const { a, b } = input as { a: number; b: number }
        return a + b
      },
    }

    const value = await sandbox.run('return await api.add({ a: 2, b: 3 })', api)

    expect(value).toBe(5)
  })

  it('ends a spinning script with cancelled when the signal aborts', async () => {
    const sandbox = createQuickJsSandbox({ isolation: 'worker', timeoutMs: 30_000 })
    const controller = new AbortController()
    setTimeout(() => controller.abort(), 100)
    const started = Date.now()

    const failure = await failureOf(
      sandbox.run('while (true) {}', {}, { signal: controller.signal }),
    )

    expect(failure.code).toBe('cancelled')
    expect(Date.now() - started).toBeLessThan(5_000)
  })
})

describe.each(['in-process', 'worker'] as const)('code mode logs and stack (%s)', (isolation) => {
  it('returns what the script logged, cut at maxLogBytes', async () => {
    const sandbox = createQuickJsSandbox({ isolation, maxLogBytes: 200 })

    const result = await sandbox.runWithLogs(
      'console.log("hello", { a: 1 }); for (let i = 0; i < 100; i++) console.log("x".repeat(50)); return 7',
      {},
    )

    expect(result.value).toBe(7)
    expect(result.logs.startsWith('hello {"a":1}\n')).toBe(true)
    expect(Buffer.byteLength(result.logs)).toBeLessThanOrEqual(200)
    expect(result.logsTruncated).toBe(true)
  })

  it('ends a runaway recursion with stack_limit', async () => {
    const sandbox = createQuickJsSandbox({ isolation, maxStackSizeBytes: 65_536 })

    const failure = await failureOf(
      sandbox.run('function down(n) { return down(n + 1) + 1 } return down(0)', {}),
    )

    expect(failure.code).toBe('stack_limit')
  })
})

describe('the code-mode tool over QuickJS', () => {
  it('returns what the script logged after its result', async () => {
    const { tool } = createCodeMode({
      tools: [
        {
          name: 'noop',
          description: 'noop',
          inputSchema: { type: 'object' },
          handler: async () => 'x',
        },
      ],
      sandbox: createQuickJsSandbox(),
      onPermissionRequest: () => ({ granted: true }),
    })

    const text = await tool.handler({ code: 'console.log("seen", 2); return { total: 1 }' })

    expect(text).toBe('{"total":1}\n\nconsole output:\nseen 2')
  })
})
