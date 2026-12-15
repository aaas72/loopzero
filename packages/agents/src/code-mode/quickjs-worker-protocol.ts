/** The messages the QuickJS worker and the thread that started it exchange. Every value is JSON. */
import type { CodeModeSandboxErrorCode, QuickJsLimits } from './quickjs-contract.js'

/** From the host to the worker. */
export type ToWorker =
  | {
      readonly type: 'run'
      readonly code: string
      /** The `api` names the script may call; each call comes back to the host as a `call`. */
      readonly names: readonly string[]
      readonly limits: QuickJsLimits
    }
  | { readonly type: 'abort' }
  | { readonly type: 'settle'; readonly id: number; readonly ok: true; readonly value: unknown }
  | { readonly type: 'settle'; readonly id: number; readonly ok: false; readonly message: string }

/** From the worker to the host. */
export type FromWorker =
  | { readonly type: 'call'; readonly id: number; readonly name: string; readonly input: unknown }
  | { readonly type: 'cancel-call'; readonly id: number }
  | {
      readonly type: 'done'
      readonly ok: true
      readonly value: unknown
      readonly logs: string
      readonly logsTruncated: boolean
    }
  | {
      readonly type: 'done'
      readonly ok: false
      readonly code: CodeModeSandboxErrorCode
      readonly reason: string
    }
