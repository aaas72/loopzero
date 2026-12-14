import { describe, expect, it, vi } from 'vitest'

// The runner hands images to the model with the task, through the adapter's structured send. The
// agent below stands in for the SDK's: every `send` is recorded and each run ends at once.
const sendArgs: unknown[] = []
vi.mock('loopzero-sdk', () => ({
  Agent: {
    getOrCreate: (_id: string, _opts: Record<string, unknown>) =>
      Promise.resolve({
        send: async (input: unknown) => {
          sendArgs.push(input)
          return {
            events: async function* () {},
            wait: async () => ({ status: 'completed', result: 'ok' }),
          }
        },
        dispose: async () => {},
      }),
  },
  Tool: { create: (spec: unknown) => spec },
}))

import { AgentRunner } from '../../src/loop/agent-runner.js'

const img = { data: 'aGVsbG8=', mimeType: 'image/png' }
const runner = () =>
  AgentRunner.fromSpec({
    name: 'reviewer',
    compiled: { tools: [] } as never,
    maxIterations: 3,
  }).build()

describe('a runner given images', () => {
  it('sends them with the task, in the structured form', async () => {
    sendArgs.length = 0
    await runner().run('look at this frame', { apiKey: 'k', images: [img] })
    expect(sendArgs[0]).toEqual({ text: 'look at this frame', images: [img] })
  })

  it('sends the plain task when it has none', async () => {
    sendArgs.length = 0
    await runner().run('no picture', { apiKey: 'k' })
    expect(sendArgs[0]).toBe('no picture')
  })

  it('sends them once: a later round continues the same session and does not send them again', async () => {
    sendArgs.length = 0
    const twoRounds = AgentRunner.fromSpec({
      name: 'reviewer',
      compiled: { tools: [] } as never,
    })
      .loopStrategy({ name: 'two-rounds', maxIterations: 2, shouldContinue: () => true })
      .reflection({ name: 'again', reflect: () => ({ continue: true, feedback: 'look again' }) })
      .build()
    await twoRounds.run('look at this frame', { apiKey: 'k', images: [img] })
    expect(sendArgs).toHaveLength(2)
    expect(sendArgs[0]).toEqual({ text: 'look at this frame', images: [img] })
    expect(typeof sendArgs[1]).toBe('string')
  })

  it('refuses images with a custom stream factory, which has no way to send them', async () => {
    const factory = async function* () {}
    await expect(
      runner().run('look', { apiKey: 'k', images: [img], streamFactory: factory }),
    ).rejects.toThrow(/images cannot be sent through a custom streamFactory/)
  })
})
