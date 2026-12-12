---
'loopzero-agents': patch
'loopclaw': patch
---

`llm_task` now reaches the model with a JSON Schema for its parameters (`prompt`, `input`, `schema`, `prompt` required). `createLlmTaskTool` returned its Zod schema as is, so the provider received the Zod object with no `properties`, and gpt-5-mini called the tool without `prompt` every time. It now goes through `Tool.create`, as the other tools of `loopzero-agents` do, so its type is the SDK's tool type: `handler` resolves to the SDK's tool result (a string or content blocks), and a caller that parsed it as a string needs `String(...)`. ([#85](https://github.com/getloopscale/loopzero/issues/85))
