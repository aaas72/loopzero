---
"loopzero-host": minor
---

`browserMcpServer({ mode: 'isolated', storageState })` starts each isolated session from a Playwright storage state file, so an agent can begin signed in without being handed credentials. The path must be absolute; a relative one throws `HostError` with code `browser_storage_state` (#106).
