import { describe, it } from 'vitest'

import { createInMemoryRunEventStore } from '../../packages/loopzero/src/server/agent/run-event-store.js'
import { createInMemoryThreadRunStore } from '../../packages/loopzero/src/server/agent/thread-run-store.js'
import {
  streamResumesOnASecondInstance,
  threadSubscribeFindsTheRunAnotherInstanceStreams,
  unknownRunIsNotFoundOnEitherInstance,
} from '../helpers/run-event-store-cases.js'

describe('shared run event store (in memory)', () => {
  it('stream resumes from a second server instance that shares the run event store', async () => {
    await streamResumesOnASecondInstance(createInMemoryRunEventStore())
  })

  it('answers 404 for a run no instance wrote to the store', async () => {
    await unknownRunIsNotFoundOnEitherInstance(createInMemoryRunEventStore())
  })

  it('finds the run another instance streams on a thread', async () => {
    await threadSubscribeFindsTheRunAnotherInstanceStreams(
      createInMemoryRunEventStore(),
      createInMemoryThreadRunStore(),
    )
  })
})
