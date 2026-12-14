import { describe, expect, it } from 'vitest'

import {
  matchAgentAuxRoute,
  serveMatchedAuxRoute,
} from '../../src/server/agent/serve-aux-routes.js'

type AuxRouteDeps = Parameters<typeof matchAgentAuxRoute>[2]

/** The MCP Server Card (modelcontextprotocol/ext-server-card) an agent can publish beside its MCP route. */
const AGENT = { name: 'triage', filePath: '/agents/triage.ts', agentPath: '/api/agents/triage' }
const CARD_URL = 'https://shop.example/api/agents/triage/mcp/server-card'
const SCHEMA = 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json'

function depsFor(mod: unknown): AuxRouteDeps {
  return {
    agents: [AGENT],
    loadModule: async () => mod,
    baseUrl: 'https://shop.example',
    appVersion: '2.1.0',
  }
}

/** A module that refuses every caller, so only a route that skips the policy can answer 200. */
const GUARDED = {
  mcp: true,
  tools: [],
  agents: {},
  policy: () => false,
  mcpServerCard: {
    name: 'example.shop/triage',
    description: 'Sorts support tickets',
    title: 'Triage',
  },
}

async function serve(method: string, url: string, mod: unknown, init: RequestInit = {}) {
  const deps = depsFor(mod)
  const route = await matchAgentAuxRoute(method, new URL(url).pathname, deps)
  if (route === null) return null
  return serveMatchedAuxRoute(route, new Request(url, { method, ...init }), deps)
}

describe('MCP server card', () => {
  it('mcp server card is readable without credentials from any origin', async () => {
    const response = await serve('GET', CARD_URL, GUARDED, {
      headers: { origin: 'https://elsewhere.example' },
    })

    expect(response?.status).toBe(200)
    expect(response?.headers.get('content-type')).toBe('application/mcp-server-card+json')
    expect(response?.headers.get('access-control-allow-origin')).toBe('*')
    expect(response?.headers.get('access-control-expose-headers')).toBe('ETag')
    expect(response?.headers.get('cache-control')).toBe('public, max-age=3600')
    expect(await response?.json()).toEqual({
      $schema: SCHEMA,
      name: 'example.shop/triage',
      version: '2.1.0',
      description: 'Sorts support tickets',
      title: 'Triage',
      remotes: [{ type: 'streamable-http', url: 'https://shop.example/api/agents/triage/mcp' }],
    })
  })

  it('the authenticated MCP route still refuses the caller the card admitted', async () => {
    const response = await serve('POST', 'https://shop.example/api/agents/triage/mcp', GUARDED, {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    })
    expect(response?.status).toBe(403)
  })

  it('answers 304 to a request that already holds the current ETag', async () => {
    const first = await serve('GET', CARD_URL, GUARDED)
    const etag = first?.headers.get('etag') ?? ''
    expect(etag).toMatch(/^"[0-9a-f]{64}"$/)

    const again = await serve('GET', CARD_URL, GUARDED, { headers: { 'if-none-match': etag } })
    expect(again?.status).toBe(304)
    expect(again?.headers.get('etag')).toBe(etag)
  })

  it('answers the CORS preflight a cross-origin If-None-Match needs', async () => {
    const response = await serve('OPTIONS', CARD_URL, GUARDED)
    expect(response?.status).toBe(204)
    expect(response?.headers.get('access-control-allow-methods')).toBe('GET')
    expect(response?.headers.get('access-control-allow-headers')).toBe(
      'Content-Type, If-None-Match',
    )
  })

  it('is not served for an agent that declares no card', async () => {
    const { mcpServerCard: _omitted, ...noCard } = GUARDED
    expect(await serve('GET', CARD_URL, noCard)).toBeNull()
  })

  it('is not served for an agent that did not opt into MCP', async () => {
    expect(await serve('GET', CARD_URL, { ...GUARDED, mcp: false })).toBeNull()
  })

  it('refuses a card whose name is not reverse-DNS with a 500 naming the field', async () => {
    const response = await serve('GET', CARD_URL, {
      ...GUARDED,
      mcpServerCard: { name: 'triage', description: 'Sorts support tickets' },
    })
    expect(response?.status).toBe(500)
    expect(await response?.text()).toContain('mcpServerCard.name')
  })
})
