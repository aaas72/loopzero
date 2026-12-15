/**
 * What any shared run event store must make true, run against each backend: a run streamed by one
 * server instance resumes on another that shares only the store.
 */
import { expect } from 'vitest'

import { handleAgentRunReconnectShared } from '../../packages/loopzero/src/server/agent/handle-agent-run-reconnect.js'
import { createInMemoryRunEventCache } from '../../packages/loopzero/src/server/agent/run-event-cache.js'
import type { RunEventStore } from '../../packages/loopzero/src/server/agent/run-event-store.js'
import { handleThreadStreamShared } from '../../packages/loopzero/src/server/agent/handle-thread-routes.js'
import { createInProcessThreadRunRegistry } from '../../packages/loopzero/src/server/agent/thread-run-registry.js'
import type { ThreadRunStore } from '../../packages/loopzero/src/server/agent/thread-run-store.js'

function reconnectRequest(lastEventId: string): Request {
  return new Request('http://x/api/agents/a/runs/r/stream', {
    headers: { 'last-event-id': lastEventId },
  })
}

async function readAll(res: Response): Promise<string> {
  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let out = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    out += decoder.decode(value, { stream: true })
  }
  return out
}

/** Wait until the store holds `count` frames of `runId`; mirroring into it is asynchronous. */
async function storeHolds(store: RunEventStore, runId: string, count: number): Promise<void> {
  const deadline = Date.now() + 5_000
  for (;;) {
    const stored = await store.read(runId, -1)
    if (stored.frames.length >= count) return
    if (Date.now() > deadline) {
      throw new Error(
        `the store held ${stored.frames.length} frames of ${runId}, expected ${count}`,
      )
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

export async function streamResumesOnASecondInstance(store: RunEventStore): Promise<void> {
  const runId = `run-${crypto.randomUUID()}`
  const instanceA = createInMemoryRunEventCache({ mirror: () => store })
  const instanceB = createInMemoryRunEventCache({ mirror: () => store })
  instanceA.begin(runId)
  instanceA.append(runId, '"frame-0"')
  instanceA.append(runId, '"frame-1"')
  instanceA.append(runId, '"frame-2"')
  await storeHolds(store, runId, 3)

  const response = await handleAgentRunReconnectShared(
    runId,
    reconnectRequest('0'),
    instanceB,
    store,
  )
  expect(response.status).toBe(200)
  const body = readAll(response)
  instanceA.append(runId, '"frame-3"')
  instanceA.end(runId)
  const text = await body

  expect(text).not.toContain('frame-0')
  expect(text.indexOf('frame-1')).toBeGreaterThan(-1)
  expect(text.indexOf('frame-2')).toBeGreaterThan(text.indexOf('frame-1'))
  expect(text.indexOf('frame-3')).toBeGreaterThan(text.indexOf('frame-2'))
  expect(text.trimEnd().endsWith('data: [DONE]')).toBe(true)
}

export async function unknownRunIsNotFoundOnEitherInstance(store: RunEventStore): Promise<void> {
  const response = await handleAgentRunReconnectShared(
    `run-${crypto.randomUUID()}`,
    reconnectRequest('0'),
    createInMemoryRunEventCache({ mirror: () => store }),
    store,
  )
  expect(response.status).toBe(404)
}

export async function threadSubscribeFindsTheRunAnotherInstanceStreams(
  runStore: RunEventStore,
  threadStore: ThreadRunStore,
): Promise<void> {
  const sessionId = `thread-${crypto.randomUUID()}`
  const runId = `run-${crypto.randomUUID()}`
  const cacheA = createInMemoryRunEventCache({ mirror: () => runStore })
  const registryA = createInProcessThreadRunRegistry({ mirror: () => threadStore })
  cacheA.begin(runId)
  registryA.startRun(sessionId, runId)
  cacheA.append(runId, '"thread-frame-0"')
  await storeHolds(runStore, runId, 1)
  await threadStoreHolds(threadStore, sessionId, runId)

  const response = await handleThreadStreamShared(
    sessionId,
    new Request('http://x/api/threads/t/stream'),
    {
      registry: createInProcessThreadRunRegistry(),
      cache: createInMemoryRunEventCache({ mirror: () => runStore }),
      idleWaitMs: 1_000,
      shared: { threads: threadStore, runs: runStore },
    },
  )
  const body = readAll(response)
  cacheA.end(runId)
  registryA.endRun(sessionId, runId)

  expect(await body).toContain('thread-frame-0')
}

async function threadStoreHolds(
  store: ThreadRunStore,
  sessionId: string,
  runId: string,
): Promise<void> {
  const deadline = Date.now() + 5_000
  while ((await store.getActive(sessionId)) !== runId) {
    if (Date.now() > deadline) throw new Error(`the thread store never recorded ${runId}`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}
