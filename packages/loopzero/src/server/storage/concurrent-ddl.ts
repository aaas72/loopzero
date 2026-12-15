/**
 * SQLSTATEs a concurrent `CREATE ... IF NOT EXISTS` raises when another session created the same
 * object first: unique_violation (on a catalog index such as `pg_type_typname_nsp_index`),
 * duplicate_table and duplicate_object.
 *
 * Its own module so a store can use it without importing the job backend and what that pulls in.
 */
const CONCURRENT_DDL_CODES = new Set(['23505', '42P07', '42710'])

/** Did this error come from losing a concurrent `CREATE ... IF NOT EXISTS` race? */
export function isConcurrentDdlRace(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code
  return typeof code === 'string' && CONCURRENT_DDL_CODES.has(code)
}
