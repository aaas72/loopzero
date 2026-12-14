import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  type AcpToolTransport,
  createACPTool,
  NodeAcpTransport,
} from '../../src/server/agent/acp-tool.js'

/**
 * `persistSession: true` keeps one agent process and one ACP session across calls, so the coding
 * agent remembers the previous turn. The agent is the real handshake-enforcing fixture process.
 */
const AGENT = fileURLToPath(
  new URL('./fixtures/handshake-enforcing-acp-agent.mjs', import.meta.url),
)

interface Recorded {
  readonly methods: string[]
  readonly promptSessions: unknown[]
  readonly transports: NodeAcpTransport[]
}

function recordingTool(persistSession: boolean | undefined, recorded: Recorded) {
  return createACPTool({
    command: process.execPath,
    args: [AGENT],
    name: 'code_agent',
    description: 'A coding agent',
    onPermissionRequest: () => ({ granted: false }),
    persistSession,
    transportFactory: (config): AcpToolTransport => {
      const real = new NodeAcpTransport(config.command, config.args, config.cwd)
      recorded.transports.push(real)
      return {
        send: (line) => {
          for (const frame of line.split('\n').filter((l) => l.trim().length > 0)) {
            const parsed = JSON.parse(frame) as {
              method?: unknown
              params?: { sessionId?: unknown }
            }
            if (typeof parsed.method !== 'string') continue
            recorded.methods.push(parsed.method)
            if (parsed.method === 'session/prompt')
              recorded.promptSessions.push(parsed.params?.sessionId)
          }
          real.send(line)
        },
        subscribe: (onData) => {
          real.subscribe(onData)
        },
        close: () => real.close(),
        onClose: (listener) => {
          real.onClose(listener)
        },
      }
    },
  })
}

function fresh(): Recorded {
  return { methods: [], promptSessions: [], transports: [] }
}

describe('an ACP tool with persistSession', () => {
  it('acp tool reuses one session across calls when persistSession is on', async () => {
    const recorded = fresh()
    const tool = recordingTool(true, recorded)
    try {
      expect(await tool.handler({ message: 'first' })).toBe('echo:first')
      expect(await tool.handler({ message: 'second' })).toBe('echo:second')
    } finally {
      await tool.close()
    }

    expect(recorded.methods).toEqual([
      'initialize',
      'session/new',
      'session/prompt',
      'session/prompt',
    ])
    expect(recorded.transports).toHaveLength(1)
    expect(recorded.promptSessions[0]).toBeTypeOf('string')
    expect(recorded.promptSessions[1]).toBe(recorded.promptSessions[0])
  })

  it('close ends the agent process the session kept', async () => {
    const recorded = fresh()
    const tool = recordingTool(true, recorded)
    await tool.handler({ message: 'first' })
    await tool.close()

    let closedWith: unknown
    recorded.transports[0]?.onClose((error) => {
      closedWith = error
    })
    expect(closedWith).toBeDefined()
  })

  it('starts a new agent when the kept one exited between calls', async () => {
    const recorded = fresh()
    const tool = recordingTool(true, recorded)
    try {
      await tool.handler({ message: 'first' })
      await recorded.transports[0]?.close()
      expect(await tool.handler({ message: 'second' })).toBe('echo:second')
    } finally {
      await tool.close()
    }

    expect(recorded.transports).toHaveLength(2)
    expect(recorded.methods.filter((m) => m === 'session/new')).toHaveLength(2)
  })

  it('opens a new session per call when persistSession is absent', async () => {
    const recorded = fresh()
    const tool = recordingTool(undefined, recorded)
    await tool.handler({ message: 'first' })
    await tool.handler({ message: 'second' })

    expect(recorded.methods.filter((m) => m === 'session/new')).toHaveLength(2)
    expect(recorded.transports).toHaveLength(2)
  })
})
