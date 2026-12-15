/**
 * The shared run event store and thread run store on PostgreSQL, through any `pg.Pool`-compatible
 * pool. Each creates its tables on first use.
 */
import { isConcurrentDdlRace } from '../storage/concurrent-ddl.js'
import type { PoolLike } from '../storage/storage-types.js'

import type { RunEventStore, StoredFrame, StoredRun } from './run-event-store.js'
import type { ThreadRunStore } from './thread-run-store.js'

const DEFAULT_RETAIN_ENDED_RUNS_MS = 5 * 60_000
const IDENTIFIER = /^[a-z_][a-z0-9_]{0,40}$/

function checkedPrefix(prefix: string): string {
  if (!IDENTIFIER.test(prefix)) {
    throw new Error(
      `run event store: tablePrefix must be a lowercase SQL identifier of at most 41 characters (letters, digits, _), got "${prefix}"`,
    )
  }
  return prefix
}

const MAX_MIGRATE_ATTEMPTS = 3

/**
 * Instances booting together create the same tables at once, and the losers of that race fail with
 * a unique violation; they run the migration again and find the tables the winner made.
 */
async function migrateRacing(migrate: () => Promise<void>): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await migrate()
      return
    } catch (error) {
      if (attempt >= MAX_MIGRATE_ATTEMPTS || !isConcurrentDdlRace(error)) throw error
    }
  }
}

/** Run a migration once per store; a failed one is retried on the next call. */
function once(migrate: () => Promise<void>): () => Promise<void> {
  let done: Promise<void> | undefined
  return () => {
    done ??= migrateRacing(migrate).catch((error: unknown) => {
      done = undefined
      throw error
    })
    return done
  }
}

export interface PostgresRunEventStoreOptions {
  readonly pool: PoolLike
  /** Prefix of the two tables, `<prefix>_runs` and `<prefix>_run_events`. Default `loopzero`. */
  readonly tablePrefix?: string
  /** How long an ended run stays readable before it is pruned. Default 5 minutes, as in memory. */
  readonly retainEndedRunsMs?: number
}

export function createPostgresRunEventStore(options: PostgresRunEventStoreOptions): RunEventStore {
  const prefix = checkedPrefix(options.tablePrefix ?? 'loopzero')
  const runs = `${prefix}_runs`
  const events = `${prefix}_run_events`
  const retainMs = options.retainEndedRunsMs ?? DEFAULT_RETAIN_ENDED_RUNS_MS
  const { pool } = options
  const ready = once(async () => {
    await pool.query(
      `CREATE TABLE IF NOT EXISTS ${runs} (run_id TEXT PRIMARY KEY, ended BOOLEAN NOT NULL DEFAULT FALSE, ended_at TIMESTAMPTZ)`,
    )
    await pool.query(
      `CREATE TABLE IF NOT EXISTS ${events} (run_id TEXT NOT NULL REFERENCES ${runs} (run_id) ON DELETE CASCADE, seq INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (run_id, seq))`,
    )
  })
  const begin = async (runId: string): Promise<void> => {
    await ready()
    await pool.query(`INSERT INTO ${runs} (run_id) VALUES ($1) ON CONFLICT (run_id) DO NOTHING`, [
      runId,
    ])
  }
  return {
    begin,
    async append(runId, frame) {
      await begin(runId)
      await pool.query(
        `INSERT INTO ${events} (run_id, seq, data) VALUES ($1, $2, $3) ON CONFLICT (run_id, seq) DO NOTHING`,
        [runId, frame.seq, frame.data],
      )
    },
    async end(runId) {
      await ready()
      await pool.query(`UPDATE ${runs} SET ended = TRUE, ended_at = NOW() WHERE run_id = $1`, [
        runId,
      ])
      await pool.query(
        `DELETE FROM ${runs} WHERE ended AND ended_at < NOW() - ($1::double precision * INTERVAL '1 millisecond')`,
        [retainMs],
      )
    },
    async read(runId, afterSeq): Promise<StoredRun> {
      await ready()
      // The end is read before the frames: a run seen ended has all its frames written already.
      const run = await pool.query<{ ended: boolean }>(
        `SELECT ended FROM ${runs} WHERE run_id = $1`,
        [runId],
      )
      if (run.rows.length === 0) return { known: false, frames: [], ended: false }
      const ended = run.rows[0].ended
      const frames = await pool.query<StoredFrame>(
        `SELECT seq, data FROM ${events} WHERE run_id = $1 AND seq > $2 ORDER BY seq`,
        [runId, afterSeq],
      )
      return { known: true, frames: frames.rows, ended }
    },
  }
}

export interface PostgresThreadRunStoreOptions {
  readonly pool: PoolLike
  /** Prefix of the table `<prefix>_thread_runs`. Default `loopzero`. */
  readonly tablePrefix?: string
}

export function createPostgresThreadRunStore(
  options: PostgresThreadRunStoreOptions,
): ThreadRunStore {
  const table = `${checkedPrefix(options.tablePrefix ?? 'loopzero')}_thread_runs`
  const { pool } = options
  const ready = once(async () => {
    await pool.query(
      `CREATE TABLE IF NOT EXISTS ${table} (session_id TEXT PRIMARY KEY, run_id TEXT NOT NULL)`,
    )
  })
  return {
    async setActive(sessionId, runId) {
      await ready()
      await pool.query(
        `INSERT INTO ${table} (session_id, run_id) VALUES ($1, $2) ON CONFLICT (session_id) DO UPDATE SET run_id = EXCLUDED.run_id`,
        [sessionId, runId],
      )
    },
    async clearActive(sessionId, runId) {
      await ready()
      await pool.query(`DELETE FROM ${table} WHERE session_id = $1 AND run_id = $2`, [
        sessionId,
        runId,
      ])
    },
    async getActive(sessionId) {
      await ready()
      const result = await pool.query<{ run_id: string }>(
        `SELECT run_id FROM ${table} WHERE session_id = $1`,
        [sessionId],
      )
      return result.rows[0]?.run_id ?? null
    },
  }
}
