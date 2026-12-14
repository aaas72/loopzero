---
"loopzero": minor
---

The MCP server answers `initialize` with a real version instead of `"1.0"`: the app's `package.json` version on the routes the dev server, `loopzero start` and `loopzero mcp` serve, and the loopzero version otherwise. `McpToolsOptions.serverInfo` sets the version and a display `title` for a server built from a tool list, and `serveMcpStdio` takes the same options (#101).
