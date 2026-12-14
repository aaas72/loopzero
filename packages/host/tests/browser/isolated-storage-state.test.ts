import { describe, expect, it } from 'vitest'

import { browserMcpServer } from '../../src/browser/index.js'
import { HostError } from '../../src/index.js'

/** An isolated browser can start signed in, from a Playwright storage state file. */
const DEPS = { resolveCli: () => '/cli.js', proxyPath: '/proxy.js' }

function serverArgsOf(config: ReturnType<typeof browserMcpServer>): readonly string[] {
  const args = config.type === 'stdio' ? (config.args ?? []) : []
  return args.slice(args.indexOf('/cli.js') + 1)
}

describe('isolated browser storage state', () => {
  it('isolated browser server passes an absolute storage state path to the playwright server', () => {
    const config = browserMcpServer(
      { mode: 'isolated', storageState: '/home/app/.auth/state.json' },
      DEPS,
    )
    expect(serverArgsOf(config)).toEqual([
      '--headless',
      '--isolated',
      '--storage-state',
      '/home/app/.auth/state.json',
    ])
  })

  it('refuses a relative storage state path with a HostError', () => {
    expect(() =>
      browserMcpServer({ mode: 'isolated', storageState: '.auth/state.json' }, DEPS),
    ).toThrow(HostError)
  })

  it('passes no storage state when none is given', () => {
    expect(serverArgsOf(browserMcpServer({ mode: 'isolated' }, DEPS))).toEqual([
      '--headless',
      '--isolated',
    ])
  })
})
