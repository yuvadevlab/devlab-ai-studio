# DevLab AI Studio Streaming Gateway (`apps/gateway`)

NestJS 11 high-throughput LLM proxy and SSE streaming gateway resolving versioned agent profiles and flushing bounded telemetry batches to `apps/api`.

- **Local Port:** `:8002`
- **Dev URL:** `https://devlab-ai-studio-gateway-dev-3vk6wlo5vq-as.a.run.app`
- **Prod URL:** `https://devlab-ai-studio-gateway-3vk6wlo5vq-as.a.run.app`
- **Root Docs:** [`../../README.md`](../../README.md) · [`../../docs/architecture.md`](../../docs/architecture.md)

## Responsibilities

- Resolves active profile instructions, model routing, and fallback chains from `STUDIO_API_URL` with TTL caching.
- Streams OpenAI-compatible SSE responses (`POST /api/v1/chat/stream`) for **FinAI** (`fin-ai`) and Studio Playground.
- Publishes run, attempt, and tool-execution telemetry directly to `STUDIO_API_URL/api/v1/telemetry/ingest`.

## Commands

```bash
pnpm --filter @devlab-ai-studio/gateway dev
pnpm --filter @devlab-ai-studio/gateway typecheck
pnpm --filter @devlab-ai-studio/gateway lint
pnpm --filter @devlab-ai-studio/gateway build
```
