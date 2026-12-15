/**
 * Serve a run this instance did not stream from the shared {@link RunEventStore}: replay the frames
 * after `Last-Event-ID`, then poll the store for new ones until the run ends or the client leaves.
 */
import { encodeSse, formatSseFrame, SSE_DONE_FRAME } from './durable-ui-message-stream-response.js'
import type { RunEventStore, StoredRun } from './run-event-store.js'

/** How often a run read from the store is polled for new frames. */
const STORE_POLL_MS = 250

/**
 * The SSE body for a run the store knows. `first` is the read that found it, so the caller can
 * answer 404 before committing to a stream.
 */
export function streamRunFromStore(
  store: RunEventStore,
  runId: string,
  first: StoredRun,
  afterSeq: number,
  signal: AbortSignal,
): ReadableStream<Uint8Array> {
  let lastSeq = afterSeq
  let timer: ReturnType<typeof setTimeout> | undefined
  return new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false
      const close = (): void => {
        if (closed) return
        closed = true
        clearTimeout(timer)
        controller.enqueue(encodeSse(SSE_DONE_FRAME))
        controller.close()
      }
      const deliver = (run: StoredRun): void => {
        for (const frame of run.frames) {
          if (frame.seq <= lastSeq) continue
          controller.enqueue(encodeSse(formatSseFrame(frame.seq, frame.data)))
          lastSeq = frame.seq
        }
      }
      const poll = (): void => {
        timer = setTimeout(() => {
          void store.read(runId, lastSeq).then(
            (run) => {
              if (closed) return
              deliver(run)
              if (run.ended || !run.known) close()
              else poll()
            },
            (error: unknown) => {
              if (closed) return
              closed = true
              controller.error(error)
            },
          )
        }, STORE_POLL_MS)
      }
      signal.addEventListener('abort', () => {
        if (closed) return
        closed = true
        clearTimeout(timer)
        controller.close()
      })
      deliver(first)
      if (first.ended) close()
      else poll()
    },
    cancel() {
      clearTimeout(timer)
    },
  })
}
