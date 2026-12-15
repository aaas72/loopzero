/**
 * The types and the error the QuickJS sandbox, its worker client and its worker share. A module of
 * its own so the worker client does not import the sandbox that imports it.
 */
import { LoopZeroAgentError } from 'loopzero-sdk/errors'

export interface QuickJsSandboxOptions {
  /** The whole run's bound, host calls included. Default 10000. */
  readonly timeoutMs?: number
  /** The runtime's allocation limit. Default 33554432 (32 MiB). */
  readonly memoryLimitBytes?: number
  /** How many `api` calls one run may make. Default 16. */
  readonly maxCalls?: number
  /** The VM's stack limit; a deeper recursion ends the run with `stack_limit`. Default 262144 (256 KiB). */
  readonly maxStackSizeBytes?: number
  /** How much of what the script writes with `console.*` is kept, in UTF-8 bytes. Default 16384. */
  readonly maxLogBytes?: number
  /**
   * Where the script runs. `'in-process'` (the default) runs it on the caller's thread: a script that
   * never awaits holds the event loop until its deadline. `'worker'` runs each script on its own
   * `node:worker_threads` worker, so the host keeps serving while it spins, and a script that ignores
   * its deadline or a cancellation is ended by terminating the worker.
   */
  readonly isolation?: 'in-process' | 'worker'
}

/** The run limits, every one resolved to a number. */
export type QuickJsLimits = Required<Omit<QuickJsSandboxOptions, 'isolation'>>

export type CodeModeSandboxErrorCode =
  | 'script_error'
  | 'timeout'
  | 'memory_limit'
  | 'stack_limit'
  | 'call_limit'
  | 'unserialisable_result'
  | 'cancelled'
  | 'host_call_unsettled'
  | 'worker_failed'

/** A script run that did not produce a JSON value, with the reason as a stable code. */
export class CodeModeSandboxError extends LoopZeroAgentError {
  override readonly name = 'CodeModeSandboxError'

  constructor(
    readonly code: CodeModeSandboxErrorCode,
    /** The reason alone, without the `code-mode sandbox: <code>:` prefix the message carries. */
    readonly reason: string,
  ) {
    // A script that failed fails the same way when it is run again unchanged.
    super(`code-mode sandbox: ${code}: ${reason}`, { code, isRetryable: false })
  }
}

/** What one run produced: the script's JSON value and what it logged. */
export interface QuickJsRunResult {
  readonly value: unknown
  readonly logs: string
  readonly logsTruncated: boolean
}
