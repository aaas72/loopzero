import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import packageJson from '../../package.json' with { type: 'json' }
import { handleMcpToolsJsonRpc } from '../../src/server/agent/index.js'
import { appVersionOf } from '../../src/config/app-version.js'
import { serveMatchedAuxRoute } from '../../src/server/agent/serve-aux-routes.js'

/** `initialize` names the server with a real version: the app's when known, else the framework's. */
const INITIALIZE = { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }

async function serverInfoOf(response: Response): Promise<unknown> {
  return ((await response.json()) as { result: { serverInfo: unknown } }).result.serverInfo
}

describe('MCP initialize serverInfo', () => {
  it('answers with the version and title it was given', async () => {
    const info = await serverInfoOf(
      await handleMcpToolsJsonRpc([], 'docs', INITIALIZE, {
        serverInfo: { version: '2.3.4', title: 'Docs search' },
      }),
    )
    expect(info).toEqual({ name: 'docs', version: '2.3.4', title: 'Docs search' })
  })

  it('answers with the loopzero version when none is given', async () => {
    const info = await serverInfoOf(await handleMcpToolsJsonRpc([], 'docs', INITIALIZE))
    expect(info).toEqual({ name: 'docs', version: packageJson.version })
  })

  it("answers an app agent's route with the app's version", async () => {
    const response = await serveMatchedAuxRoute(
      {
        kind: 'mcp',
        agent: { name: 'triage', filePath: '/agents/triage.ts', agentPath: '/api/agents/triage' },
        mod: { mcp: true, tools: [], agents: {} },
      },
      new Request('http://localhost/api/agents/triage/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://localhost' },
        body: JSON.stringify(INITIALIZE),
      }),
      {
        agents: [],
        loadModule: async () => ({}),
        baseUrl: 'http://localhost',
        csrfMode: 'off',
        appVersion: '4.5.6',
      } as never,
    )
    expect(await serverInfoOf(response)).toEqual({ name: 'triage', version: '4.5.6' })
  })
})

describe('appVersionOf', () => {
  it('reads the version of the package.json at the project root', () => {
    const root = mkdtempSync(join(tmpdir(), 'app-version-'))
    try {
      writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'shop', version: '1.8.0' }))
      expect(appVersionOf(root)).toBe('1.8.0')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('is undefined when the project has no package.json', () => {
    const root = mkdtempSync(join(tmpdir(), 'app-version-none-'))
    try {
      expect(appVersionOf(root)).toBeUndefined()
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
