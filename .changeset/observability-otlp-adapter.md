---
'loopzero': minor
---

`otlpAdapter({ endpoint, headers })` in `loopzero/server/observability` exports the server's spans to any OpenTelemetry collector as OTLP/HTTP JSON at `<endpoint>/v1/traces`, for `observability.provider`. It refuses an endpoint that is not an http(s) URL. The `loopscale-cloud` adapter now extends the same batching exporter, so its `name` is typed `string` where it was the literal `'loopscale-cloud'`; the value is unchanged (#107).
