import { createServer, type Server } from 'node:http'

import { afterEach, describe, expect, it } from 'vitest'

import { otlpAdapter } from '../../src/server/observability/index.js'

/** A collector stand-in that records each request's path, headers and JSON body. */
async function startCollector(): Promise<{
  server: Server
  url: string
  received: { path: string; headers: Record<string, unknown>; body: unknown }[]
}> {
  const received: { path: string; headers: Record<string, unknown>; body: unknown }[] = []
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', (chunk: Buffer) => {
      body += chunk.toString()
    })
    req.on('end', () => {
      received.push({ path: req.url ?? '', headers: req.headers, body: JSON.parse(body) })
      res.statusCode = 200
      res.end('{}')
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (typeof address !== 'object' || address === null) throw new Error('bind failed')
  return { server, url: `http://127.0.0.1:${address.port}`, received }
}

describe('otlpAdapter', () => {
  let server: Server | undefined
  afterEach(async () => {
    if (server !== undefined) await new Promise<void>((r) => server?.close(() => r()))
    server = undefined
  })

  it('otlp adapter posts the spans to the configured endpoint', async () => {
    const collector = await startCollector()
    server = collector.server
    const adapter = otlpAdapter({ endpoint: `${collector.url}/`, headers: { 'x-api-key': 'k' } })

    adapter.startSpan('http.request', { 'http.method': 'GET' }).end()
    await adapter.flush()
    await adapter.shutdown()

    expect(collector.received).toHaveLength(1)
    expect(collector.received[0]?.path).toBe('/v1/traces')
    expect(collector.received[0]?.headers['x-api-key']).toBe('k')
    expect(JSON.stringify(collector.received[0]?.body)).toContain('"name":"http.request"')
  })

  it('is named otlp', () => {
    const adapter = otlpAdapter({ endpoint: 'http://127.0.0.1:4318' })
    expect(adapter.name).toBe('otlp')
    void adapter.shutdown()
  })

  it('refuses an endpoint that is not an http(s) URL', () => {
    expect(() => otlpAdapter({ endpoint: 'collector:4318' })).toThrow(
      'otlpAdapter: endpoint must be an http(s) URL, got "collector:4318"',
    )
  })
})
