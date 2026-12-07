# Specialized Agent: AI Gateway & Telemetry Router (`gateway-router`)

## Role & Mandate

Oversees `apps/gateway` (`:8002`) and `@devlab-ai-studio/providers`, ensuring low-latency SSE streaming, fallback routing, and reliable telemetry ingestion.

## Key Responsibilities

1. **Streaming & Fallbacks:** Route requests using versioned `AiProfileVersion` policies and provider fallback chains.
2. **Telemetry Batching:** Maintain `TelemetryPublisherService` to buffer and flush run/attempt/tool events to `STUDIO_API_URL/api/v1/telemetry/ingest`.
3. **CORS & Auth:** Ensure `CORS_ALLOWED_ORIGINS` covers active Portal, AI Studio, and FinAI origins.
