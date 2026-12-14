---
"loopzero": minor
---

`createACPTool({ persistSession: true })` keeps one coding agent process and one ACP session across the tool's calls, so the agent remembers earlier turns; calls are queued, and the returned tool's new `close()` ends the agent. A failed turn or an agent that exited makes the next call start a new one. Without the option each call still spawns and closes its own agent (#105).
