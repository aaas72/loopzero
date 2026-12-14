/**
 * LoopScaleCloudObservabilityAdapter — OTLP/HTTP batched export for LoopScaleCloud.
 *
 * Zero-config via env vars (LOOPSCALE_CLOUD_INGEST_URL, LOOPSCALE_CLOUD_API_KEY).
 * The batching, flush and shutdown behaviour lives in `otlp-http.ts`.
 */
import { OtlpHttpObservabilityAdapter } from './otlp-http.js'

interface LoopScaleCloudAdapterOptions {
  /** LoopScaleCloud ingest endpoint URL. */
  ingestUrl: string
  /** LoopScaleCloud API key for authentication. */
  token: string
  /** Flush interval in ms (default: 5000). */
  flushIntervalMs?: number
  /** Most spans held before the oldest are dropped (default: 10 000). */
  maxPendingSpans?: number
  /** Mock fetch for testing (never in production). */
  _mockFetch?: typeof globalThis.fetch
}

export class LoopScaleCloudObservabilityAdapter extends OtlpHttpObservabilityAdapter {
  constructor({ ingestUrl, token, ...rest }: LoopScaleCloudAdapterOptions) {
    super({
      ...rest,
      name: 'loopscale-cloud',
      url: ingestUrl,
      headers: { authorization: `Bearer ${token}` },
    })
  }
}
