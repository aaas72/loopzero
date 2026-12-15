import { afterAll, describe, it } from 'vitest'

import {
  createPostgresRunEventStore,
  createPostgresThreadRunStore,
} from '../../packages/loopzero/src/server/agent/run-event-store-postgres.js'
import type { PoolLike } from '../../packages/loopzero/src/server/storage/storage-types.js'
import {
  streamResumesOnASecondInstance,
  threadSubscribeFindsTheRunAnotherInstanceStreams,
  unknownRunIsNotFoundOnEitherInstance,
} from '../helpers/run-event-store-cases.js'

const POSTGRES_URL = process.env.POSTGRES_URL

const pgModule = (await import(/* @vite-ignore */ 'pg' as string).catch(() => undefined)) as
  | { default?: { Pool: new (o: object) => PoolLike & { end(): Promise<void> } } }
  | undefined

describe.skipIf(!POSTGRES_URL)('shared run event store (real Postgres)', () => {
  const Pool = pgModule?.default?.Pool
  if (!Pool) throw new Error('POSTGRES_URL is set but `pg` does not resolve')
  const pool = new Pool({ connectionString: POSTGRES_URL, max: 4 })
  afterAll(async () => {
    await pool.end()
  })

  it('stream resumes from a second server instance that shares the run event store', async () => {
    await streamResumesOnASecondInstance(createPostgresRunEventStore({ pool }))
  })

  it('answers 404 for a run no instance wrote to the store', async () => {
    await unknownRunIsNotFoundOnEitherInstance(createPostgresRunEventStore({ pool }))
  })

  it('finds the run another instance streams on a thread', async () => {
    await threadSubscribeFindsTheRunAnotherInstanceStreams(
      createPostgresRunEventStore({ pool }),
      createPostgresThreadRunStore({ pool }),
    )
  })
})
