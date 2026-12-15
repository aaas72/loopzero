---
"loopzero-agents": minor
---

Run code-mode scripts in a worker, with a stack limit and console output (#111). `createQuickJsSandbox({ isolation: 'worker' })` runs each script on its own `node:worker_threads` worker, so a script that never awaits no longer holds the host's event loop; it still ends with `timeout` at its deadline, and a cancelled run is ended by terminating the worker. `maxStackSizeBytes` (default 262144) ends a deeper recursion with the new `stack_limit` code. Scripts now have a `console` whose output, kept up to `maxLogBytes` (default 16384), comes back from the new `runWithLogs` and after the code-mode tool's result. `Sandbox` gains an optional `runWithLogs`, `CodeModeSandboxError` gains `reason`, and the codes gain `worker_failed`.
