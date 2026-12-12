---
'loopzero-agents': patch
'loopclaw': patch
---

`llm_task` now reaches the model with a JSON Schema for its parameters (`prompt`, `input`, `schema`, `prompt` required). `createLlmTaskTool` returned its Zod schema as is, so the provider received the Zod object with no `properties`, and gpt-5-mini called the tool without `prompt` every time. It now goes through `Tool.create`, as the other tools of `loopzero-agents` do. ([#85](https://github.com/getloopscale/loopzero/issues/85))
