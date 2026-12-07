# DevLab AI Studio — Detailed Architecture & Request Lifecycle

**Maintainer:** Yuva DevLab ([yuva.devlab@gmail.com](mailto:yuva.devlab@gmail.com))  
**Related:** [`../README.md`](../README.md) · [`adr/0001-portal-auth-and-tenant-isolation.md`](adr/0001-portal-auth-and-tenant-isolation.md)

---

## 1. End-to-End Request Lifecycle

### 1.1 Console & Control Plane Flow (`apps/web` → `apps/api`)

1. **Edge SSO (`apps/web/src/middleware.ts`):** Intercepts protected console routes (`/overview`, `/providers`, `/models`, `/apps`, `/profiles`, `/telemetry`, `/playground`), validates session cookie presence, and redirects unauthenticated browsers to DevLab Portal (`/login?app=ai-studio&redirect=...`).
2. **Client Hydration (`StudioProviders` + `StudioSessionSync`):** Hydrates `DevLabAuthProvider` with `enforceAppAccess`, rendering `AccessDeniedScreen` if the user's `apps` claim lacks `ai-studio` or `devlab-ai-studio`.
3. **API Verification (`PortalAuthGuard` in `apps/api`):** Validates RS256 JWTs against `DEVLAB_PORTAL_API_URL/.well-known/jwks.json` (`iss` must match `DEVLAB_PORTAL_API_URL`), verifies `hasAppAccess`, and scopes DB queries by `tenant_id`.

### 1.2 Gateway Streaming Flow (`fin-ai` / `apps/web` → `apps/gateway`)

1. Consumer sends `POST /api/v1/chat/stream` with a Portal JWT or M2M `dlk_*` key.
2. `apps/gateway` resolves the active `AiProfileVersion` (model, temperature, system prompt, fallback models) from `apps/api` with TTL caching.
3. Provider credentials are decrypted in `apps/api` using `STUDIO_MASTER_KEY` (AES-256-GCM) and routed across configured providers (OpenAI, Anthropic, Google Gemini, Groq, Ollama).
4. `TelemetryPublisherService` batches `AgentRun`, `LlmAttempt`, and `ToolExecution` events and flushes them to `apps/api` (`POST /api/v1/telemetry/ingest`).

---

## 2. Database Schema (`packages/database/prisma/schema.prisma`)

- **`Provider` (`providers`):** Upstream provider metadata, encrypted secret payload, optional `tenant_id`.
- **`ModelCatalog` (`model_catalog`):** Supported models, context windows, and per-1M token input/output pricing.
- **`ConsumerApp` (`consumer_apps`):** Registered consumer apps (`fin-ai`, `ai-studio`) synced from Portal, with `monthlyBudgetUsd` and `tenant_id`.
- **`AiProfile` & `AiProfileVersion`:** Versioned prompt/policy configurations per consumer app.
- **`AgentRun`, `LlmAttempt`, `ToolExecution`, `RunFeedback`:** Full execution, latency, token, and cost ledger.
