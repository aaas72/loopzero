/**
 * `/compact` through `startLoopClaw` over the real SDK, its model replaced by the loopback stub:
 * the turn after the compaction must still carry what the conversation said before it.
 */
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { Agent, withCwdMutex } from 'loopzero-sdk'
import { whenTranscriptWritten } from 'loopzero-host/chat-commands'
import { afterAll, describe, expect, it, vi } from 'vitest'

import { startLoopClaw } from '../src/composition.js'
import type { RunningLoopClaw } from '../src/composition.js'
import { agentIdFor } from '../src/sessions/session-agents.js'
import { sessionKeyFor } from '../src/sessions/session-key.js'
import { capturingStream, fakeBuilders, OPEN_DMS } from './composition-fixtures.js'
import { messageEvent, waitFor } from './fakes.js'
import type { FakeAdapter } from './fakes.js'
import { startModelStub } from './session-model-stub.js'
import type { ModelStub } from './session-model-stub.js'

const STUB_KEY = 'sk-stub-key-0123456789'
const CODE_WORD = 'heron-5531'

const running: RunningLoopClaw[] = []
const roots: string[] = []
const stubs: ModelStub[] = []
afterAll(async () => {
  for (const app of running.splice(0)) {
    await app.loop.stopAll()
    await app.sessions.disposeAll()
    await app.close()
  }
  for (const stub of stubs.splice(0)) await stub.close()
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

async function say(telegram: FakeAdapter, text: string, sender: string): Promise<string> {
  const before = telegram.sent.length
  await telegram.deliver(messageEvent(telegram.platform, text, sender))
  await waitFor(() => telegram.sent.length === before + 1, 15_000, `the reply to ${text}`)
  return telegram.sent.at(-1)!.text
}

describe('/compact', () => {
  it('leaves the next turn with the summary of what came before', async () => {
    const root = mkdtempSync(join(tmpdir(), 'loopclaw-compact-'))
    roots.push(root)
    const workspace = join(root, 'workspace')
    const state = join(root, 'state')
    mkdirSync(workspace)
    mkdirSync(state)
    const stub = await startModelStub()
    stubs.push(stub)
    const { adapters, builders } = fakeBuilders()
    const log = capturingStream()
    const app = await startLoopClaw({
      env: { ...OPEN_DMS, LOOPCLAW_MEMORY: 'off', OPENROUTER_API_KEY: STUB_KEY, LOOPCLAW_WORKSPACE: workspace, LOOPCLAW_STATE_DIR: state, LOOPCLAW_TELEGRAM_TOKEN: 'telegram-token-value', LOOPCLAW_TRANSCRIPTS: 'on' },
      agentFactory: () => {
        throw new Error('the /control factory must not build a chat agent')
      },
      getOrCreate: (id, options) => Agent.getOrCreate(id, { ...options, model: { id: 'openai/stub', url: stub.url } }),
      builders,
      signals: new EventEmitter(),
      exit: vi.fn(),
      streams: [log],
      // The SDK's own compaction, with a summarizer that keeps the code word in place of its
      // auxiliary model call (which does not go to the stub).
      compact: (id, trigger) => Agent.compact(id, { trigger, summarize: () => Promise.resolve(`The user's code word is ${CODE_WORD}.`) }),
    })
    running.push(app)
    await app.loop.ready
    const telegram = adapters.get('telegram')!
    const sender = 'compact-owner'
    const agentId = agentIdFor(sessionKeyFor(messageEvent('telegram', '', sender), { dmScope: 'per-channel-peer', peerLinks: new Map() }), 0)

    await say(telegram, `My code word is ${CODE_WORD}.`, sender)
    await whenTranscriptWritten(agentId, withCwdMutex)
    await say(telegram, 'Tell me about tides.', sender)
    await whenTranscriptWritten(agentId, withCwdMutex)
    expect(await say(telegram, '/compact', sender), log.text()).toMatch(/Compacted/)
    await say(telegram, 'What is my code word?', sender)

    const last = stub.requests.at(-1)!
    expect(stub.userTexts(last).at(-1)).toBe('What is my code word?')
    expect(JSON.stringify(last.body.messages)).toContain(CODE_WORD)
  })
})
