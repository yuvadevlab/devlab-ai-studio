# Overview & Cost/Latency Telemetry (Dual-Lens Spec)

Covers `/overview`, `/telemetry`, `AnalyticsController`, `TelemetryController`, and `AppController` health endpoints in `devlab-ai-studio`.

> **Back to Index:** [Features Catalog](./README.md) · [Architecture](../architecture.md)

---

## 1. Studio Overview (`/overview`)

### User Perspective (Product & UX)

- **Route:** `/overview` (inside `(console)`)
- **Target Personas:** `SUPER_ADMIN`, `ADMIN`, `DEVELOPER`, `OPERATOR`
- **User Journey:**
  1. Displays top-level KPIs across the active tenant: configured LLM providers, active model catalog count, registered downstream applications (`fin-ai`, etc.), and recent inference spend/volume.
  2. Provides quick-jump links into `/providers`, `/models`, `/profiles`, `/telemetry`, and `/playground`.
- **UI States:**
  - **Loading:** Skeleton KPI cards while analytics and registry queries resolve.
  - **Empty:** Onboarding prompt when no providers or apps are configured yet.
  - **Access Denied:** Users without `ai-studio` access in their Portal JWT see `AccessDeniedScreen` (`403`).

### Technical Perspective (End-to-End Trace)

- **Frontend:** `apps/web/src/app/(console)/overview/page.tsx` → `OverviewFeature` (`features/overview/overview-feature.tsx`)
- **Backend:** Aggregates data from `GET /providers`, `GET /apps`, and `GET /apps/:appSlug/analytics/summary` (`analytics.controller.ts`), protected by `PortalAuthGuard` (RS256 JWKS verification against Portal).

---

## 2. Telemetry & Run Explorer (`/telemetry`)

### User Perspective (Product & UX)

- **Route:** `/telemetry` (inside `(console)`)
- **Target Personas:** AI Engineers, FinOps reviewers, Operators.
- **User Journey:**
  1. **App & Timeframe Filter:** User selects a registered app (`fin-ai`, etc.) to inspect token consumption, estimated USD cost, latency percentiles, and error rates.
  2. **Run Ledger:** Displays individual inference runs (`model`, `provider`, `promptTokens`, `completionTokens`, `latencyMs`, `costUsd`, `status`, `profileSlug`).
  3. **User Feedback Correlation:** Surfaces positive/negative user feedback attached to specific runs (`POST /apps/:appSlug/analytics/feedback`).
- **UI States:** Loading skeleton, empty state when an app has zero recorded runs, and filtered views.

### Technical Perspective (End-to-End Trace)

- **Frontend:** `apps/web/src/app/(console)/telemetry/page.tsx` → `TelemetryFeature` (`features/telemetry/telemetry-feature.tsx`)
- **Backend Endpoints:**
  - `GET /apps/:appSlug/analytics/summary` (`analytics.controller.ts`) — Returns aggregated tokens, spend, run counts, and latency metrics.
  - `GET /apps/:appSlug/analytics/runs` (`analytics.controller.ts`) — Returns paginated inference run telemetry records.
  - `POST /apps/:appSlug/analytics/feedback` (`analytics.controller.ts`) — Records thumbs-up/down and quality feedback for a run.
  - `POST /telemetry/ingest` (`telemetry.controller.ts`) — Internal ingestion endpoint called asynchronously by **AI Gateway (`:8002`)** after each SSE/completion stream finishes.
  - `GET /` (`app.controller.ts`) — Service health check.

```mermaid
sequenceDiagram
  autonumber
  participant App as Client App (e.g. FinAI)
  participant GW as AI Gateway (:8002)
  participant API as Studio API (:4002)
  participant DB as Neon Postgres (Telemetry)
  participant UI as Studio Console (/telemetry)

  App->>GW: POST /v1/chat/completions (Bearer dlk_* or app key)
  GW-->>App: SSE Token Stream
  GW->>API: POST /telemetry/ingest (tokens, latencyMs, costUsd, appSlug, profileSlug)
  API->>DB: Insert TelemetryRun
  UI->>API: GET /apps/:appSlug/analytics/summary & /runs
  API->>DB: Aggregate & query TelemetryRun
  API-->>UI: Cost, token, latency & run table
```
