import { afterEach, describe, expect, it } from 'vitest'

import { createLoopClawAgent, loopClawAgentOptions } from '../src/agent/create-agent.js'
import { agentToolOptions } from '../src/tools/tool-registry.js'
import { resolveToolSettings } from '../src/tools/tool-settings.js'
import { createWorkflowTools } from '../src/workflows/workflow-tools.js'
import { makeHostToolsWorkspace } from './host-tools-workspace.js'
import { startModelStub } from './model-stub.js'

const cleanups: (() => unknown)[] = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

interface AdvertisedTool {
  readonly function?: { readonly name?: string; readonly parameters?: Record<string, unknown> }
}

describe('the llm_task tool as the model sees it', () => {
  // The tool's Zod schema went to the provider as the Zod object itself ({ def, type }), with no
  // `properties`, so gpt-5-mini called llm_task without `prompt` (live-model run 48972713765).
  it('advertises a JSON Schema whose properties name prompt, input and schema, prompt required', async () => {
    const workspace = makeHostToolsWorkspace()
    cleanups.push(() => workspace.remove())
    const stub = await startModelStub([{ text: 'ok' }])
    cleanups.push(() => stub.close())
    const tools = createWorkflowTools({
      withDraftAgent: () => Promise.reject(new Error('not used')),
      generateObject: () => Promise.reject(new Error('not used')),
      write: () => undefined,
    })
    const settings = resolveToolSettings({}, workspace.path, { warn: () => undefined })
    const agent = await createLoopClawAgent(
      loopClawAgentOptions({
        model: { id: 'lmstudio/stub', url: stub.url },
        apiKey: 'stub-key',
        toolOptions: agentToolOptions(settings, tools),
      }),
    )
    cleanups.push(() => agent[Symbol.asyncDispose]?.())

    await (await agent.send('hello')).wait()

    const advertised = (stub.requests[0]?.tools ?? []) as AdvertisedTool[]
    const parameters = advertised.find((tool) => tool.function?.name === 'llm_task')?.function
      ?.parameters
    expect(parameters, JSON.stringify(parameters)).toMatchObject({
      type: 'object',
      required: ['prompt'],
    })
    expect(Object.keys((parameters?.properties ?? {}) as object).sort()).toEqual([
      'input',
      'prompt',
      'schema',
    ])
  })
})
