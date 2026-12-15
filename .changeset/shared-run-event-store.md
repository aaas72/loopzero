---
"loopzero": minor
---

Resume an agent run's stream on another server instance (#112). `setRunEventStore(store)` from `loopzero/server/agent` makes each instance write the runs it streams (start, frames, end) into a shared store, and a reconnect that lands on an instance without the run replays it from `Last-Event-ID` out of that store and follows it until it ends. `setThreadRunStore(store)` does the same for each thread's active run, so a thread subscriber on another instance finds it. Both ship in memory (`createInMemoryRunEventStore`, `createInMemoryThreadRunStore`) and in PostgreSQL (`createPostgresRunEventStore`, `createPostgresThreadRunStore`, over a `pg.Pool`, tables created on first use, ended runs pruned after `retainEndedRunsMs`, default 5 minutes). Without a store nothing changes: an unknown run still answers 404.
