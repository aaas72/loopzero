import type { CustomTool, ToolResultContentBlock } from 'loopzero-sdk'
import { describe, expect, it } from 'vitest'

import { handleMcpToolsJsonRpc } from '../../src/server/agent/index.js'

/**
 * A tool handler may return SDK content blocks (text and base64 images). Served over MCP, those
 * blocks reach the client as MCP `text` and `image` parts, not as a JSON string of the blocks.
 */
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

const screenshot: ToolResultContentBlock[] = [
  { type: 'text', text: 'the page' },
  { type: 'image', source: { type: 'base64', media_type: 'image/png', data: PNG_BASE64 } },
]

const tools = [
  {
    name: 'screenshot',
    description: 'Take a screenshot',
    inputSchema: { type: 'object' },
    handler: () => screenshot,
  },
  {
    name: 'status',
    description: 'Report a status object',
    inputSchema: { type: 'object' },
    handler: () => ({ ok: true }),
  },
] as unknown as CustomTool[]

async function call(name: string): Promise<{ content: unknown[]; isError: boolean }> {
  const response = await handleMcpToolsJsonRpc(tools, 'host', {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name, arguments: {} },
  })
  return ((await response.json()) as { result: { content: unknown[]; isError: boolean } }).result
}

describe('mcp tools/call with content blocks', () => {
  it('returns an image part when the tool returns an image block', async () => {
    const result = await call('screenshot')
    expect(result).toEqual({
      content: [
        { type: 'text', text: 'the page' },
        { type: 'image', data: PNG_BASE64, mimeType: 'image/png' },
      ],
      isError: false,
    })
  })

  it('keeps returning a plain object as JSON text', async () => {
    const result = await call('status')
    expect(result).toEqual({ content: [{ type: 'text', text: '{"ok":true}' }], isError: false })
  })
})
