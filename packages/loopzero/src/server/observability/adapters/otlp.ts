/**
 * `otlpAdapter` — exports the server's spans to any OpenTelemetry collector over OTLP/HTTP JSON
 * (Jaeger, Grafana Tempo, Honeycomb, Langfuse, an `otelcol` sidecar).
 *
 *   // loopzero.config.ts
 *   observability: { provider: otlpAdapter({ endpoint: 'http://localhost:4318' }) }
 */
import { OtlpHttpObservabilityAdapter } from './otlp-http.js'
import type { ObservabilityAdapter } from './types.js'

export interface OtlpAdapterOptions {
  /**
   * OTLP/HTTP base URL; spans go to `<endpoint>/v1/traces`, the same rule as the agent SDK's
   * `registerTelemetry`. MUST be an `http` or `https` URL.
   */
  endpoint: string
  /** Headers sent with every export, e.g. `{ authorization: 'Bearer …' }` or a vendor API key. */
  headers?: Record<string, string>
  /** Flush interval in ms (default: 5000). */
  flushIntervalMs?: number
  /** Most spans held before the oldest are dropped (default: 10 000). */
  maxPendingSpans?: number
}

/**
 * Build an adapter that POSTs batched spans to `<endpoint>/v1/traces`.
 *
 * @throws TypeError when `endpoint` is not an http(s) URL.
 */
export function otlpAdapter(options: OtlpAdapterOptions): ObservabilityAdapter {
  return new OtlpHttpObservabilityAdapter({
    name: 'otlp',
    url: `${baseUrlOf(options.endpoint)}/v1/traces`,
    ...(options.headers !== undefined ? { headers: options.headers } : {}),
    ...(options.flushIntervalMs !== undefined ? { flushIntervalMs: options.flushIntervalMs } : {}),
    ...(options.maxPendingSpans !== undefined ? { maxPendingSpans: options.maxPendingSpans } : {}),
  })
}

function baseUrlOf(endpoint: string): string {
  let parsed: URL
  try {
    parsed = new URL(endpoint)
  } catch {
    throw new TypeError(
      `otlpAdapter: endpoint must be an http(s) URL, got ${JSON.stringify(endpoint)}`,
    )
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new TypeError(
      `otlpAdapter: endpoint must be an http(s) URL, got ${JSON.stringify(endpoint)}`,
    )
  }
  let end = endpoint.length
  while (end > 0 && endpoint.endsWith('/', end)) end--
  return endpoint.slice(0, end)
}
