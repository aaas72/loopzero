import type { TurnAgent } from '../agent-port.js'

/** A session's agent: kept open across turns and disposed only by the chat session pool. */
export interface SessionAgent extends TurnAgent {
  dispose(): Promise<void>
}

/**
 * What one turn holds of its session's agent. It carries neither `dispose` nor
 * `Symbol.asyncDispose`, so the request container that resolves it leaves the agent open (D2).
 */
export interface SessionLease {
  readonly agent: TurnAgent
  /** The agent id of the session at its generation; what `Agent.compact` takes. */
  readonly agentId?: string
  /** Ends this turn's hold on the agent; a second call does nothing. */
  release(): void
  /**
   * Closes the agent once no turn holds it, so the session's next turn opens it again from its
   * transcript. `Agent.compact` rewrites the transcript, and an agent left open sends its next turn
   * with no history at all, neither the summary nor what came before.
   */
  reopen?(): void
}

/** The agent id of a session key at a generation. */
export function agentIdFor(key: string, generation: number): string {
  return `loopclaw-${key}-g${generation}`
}

/** The generation of `agentId` when it is an agent of session `key` (`agentIdFor(key, n)`), else undefined. */
export function generationOf(agentId: string, key: string): number | undefined {
  const prefix = `loopclaw-${key}-g`
  const rest = agentId.slice(prefix.length)
  return agentId.startsWith(prefix) && /^\d+$/.test(rest) ? Number(rest) : undefined
}

/**
 * The generation of session `key` a memory transcript belongs to: the session agent's own
 * (`agentIdFor(key, n)`) or that of the SDK's post-turn memory reviewer, which runs as
 * `<agentId>-review-<n>` and quotes the turn it reviews. Undefined for any other agent.
 */
export function transcriptGenerationOf(agentId: string, key: string): number | undefined {
  return generationOf(agentId.replace(/-review-\d+$/, ''), key)
}
