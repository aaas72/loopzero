---
"loopzero": minor
---

An agent's MCP route can tell an MCP client how to sign in. With `export const mcpOAuth = { authorizationServers: ['https://auth.example'], scopes: ['agents:run'] }` beside `export const mcp = true`, `GET /.well-known/oauth-protected-resource/api/agents/<name>/mcp` answers the protected resource metadata (RFC 9728) to any origin, and an anonymous caller the agent's `policy` refuses gets 401 with `WWW-Authenticate: Bearer resource_metadata="..."` instead of 403. A caller the policy refuses by identity still gets 403, and an agent without `mcpOAuth` answers as before. Checking the token stays with the app's `server/context.ts` (#113).
