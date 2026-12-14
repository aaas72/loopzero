---
"loopzero": patch
---

A tool served over MCP that returns image blocks now answers `tools/call` with MCP `image` parts ([#99](https://github.com/getloopscale/loopzero/issues/99)). The server turned any result that was not a string into JSON text, so an MCP client received the blocks as a string such as `[{"type":"image",...}]` and never saw the image. An array of SDK content blocks (`text` and base64 `image`) now maps part for part; a string or any other value is one `text` part, as before.
