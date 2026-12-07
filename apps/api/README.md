# DevLab AI Studio Control Plane API (`apps/api`)

NestJS 11 + Prisma 7 Control Plane managing encrypted LLM provider credentials, model catalogs, consumer app budgets, versioned AI profiles, and telemetry/cost aggregation.

- **Local Port:** `:4002`
- **Dev URL:** `https://devlab-ai-studio-api-dev-3vk6wlo5vq-as.a.run.app`
- **Prod URL:** `https://devlab-ai-studio-api-3vk6wlo5vq-as.a.run.app`
- **Root Docs:** [`../../README.md`](../../README.md) · [`../../docs/architecture.md`](../../docs/architecture.md)

## Security & Tenancy

- `PortalAuthGuard` — Verifies Portal RS256 JWTs (`DEVLAB_PORTAL_API_URL/.well-known/jwks.json`) and M2M `dlk_*` keys (`GET /api/v1/api-keys/validate`), enforcing `ai-studio` app access and `tenant_id` scoping.
- `providers` — AES-256-GCM envelope encryption (`STUDIO_MASTER_KEY`) for upstream provider API keys.
- `apps` — `GET /api/v1/apps` auto-backfills from Portal, and `POST /api/v1/apps/sync-portal` receives Portal lifecycle pushes.

## Commands

```bash
pnpm --filter @devlab-ai-studio/api dev
pnpm --filter @devlab-ai-studio/api typecheck
pnpm --filter @devlab-ai-studio/api lint
pnpm --filter @devlab-ai-studio/api build
```
