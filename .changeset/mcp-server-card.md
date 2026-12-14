---
"loopzero": minor
---

An agent that opts into MCP can publish an MCP Server Card: with `export const mcpServerCard = { name, description }` beside `export const mcp = true`, `GET /api/agents/<name>/mcp/server-card` answers `application/mcp-server-card+json` from any origin, with the app's version, the MCP route's address, `Cache-Control` and an ETag. The card skips the agent's `policy` and the MCP route keeps it. `McpServerCardDeclaration` is the declared shape (#104).
