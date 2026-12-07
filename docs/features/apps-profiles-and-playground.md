# Apps, Agent Profiles, Playground & Marketing (Dual-Lens Spec)

Covers `/apps`, `/profiles`, `/playground`, Gateway `:8002`, and all 8 `(marketing)` routes in `devlab-ai-studio`.

> **Back to Index:** [Features Catalog](./README.md) · [Architecture](../architecture.md)

---

## 1. Registered Applications & Portal Sync (`/apps`)

### User Perspective (Product & UX)

- **Route:** `/apps` (inside `(console)`)
- **Target Personas:** `SUPER_ADMIN`, `ADMIN`, `DEVELOPER`, `OPERATOR`
- **User Journey:**
  1. `AppsTable` lists all registered AI consumer apps (e.g., `fin-ai`) synced from DevLab Portal or created in Studio.
  2. Clicking **Sync from Portal** pulls the latest app registry from DevLab Portal so app slugs stay aligned across the ecosystem.
  3. Selecting an app opens `AppDrawer` to inspect/rotate its Studio gateway API key (`rotate-key`) or update app metadata.
- **UI States:** Loading skeleton, one-time key reveal on rotation, and empty state.

### Technical Perspective (End-to-End Trace)

- **Frontend (`apps/web/src/features/apps/`):** `AppsFeature`, `AppsTable`, `AppDrawer`
- **Backend (`apps/api/src/modules/apps/apps.controller.ts`):**
  - `GET /apps` — Lists registered Studio apps for the active tenant.
  - `POST /apps/sync-portal` (`@Roles(SUPER_ADMIN, ADMIN, DEVELOPER, OPERATOR)`) — Pulls app definitions from DevLab Portal.
  - `POST /apps/sync` (`@Roles(SUPER_ADMIN, ADMIN)`) — Admin-level registry synchronization endpoint (also invoked by Portal `apps-studio-sync.helper.ts`).
  - `POST /apps`, `PATCH /apps/:slug`, `DELETE /apps/:slug` (`@Roles(SUPER_ADMIN, ADMIN, DEVELOPER, OPERATOR)`) — CRUD lifecycle for Studio apps.
  - `POST /apps/:slug/rotate-key` — Rotates the app's gateway key.
  - `POST /apps/verify-key` — Used by AI Gateway (`:8002`) to verify incoming app keys.

---

## 2. Versioned Agent Profiles (`/profiles`)

### User Perspective (Product & UX)

- **Route:** `/profiles` (inside `(console)`)
- **Target Personas:** `SUPER_ADMIN`, `ADMIN`, `DEVELOPER`, `OPERATOR`
- **User Journey:**
  1. **Select App & Profile:** `ProfileListPanel` lists agent profiles scoped to an application (e.g., `fin-ai` advisor profile).
  2. **Version History:** `ProfileVersionBar` lets engineers switch between draft and published profile versions.
  3. **Policy & Prompt Engineering:** `ProfilePolicyEditor` configures system prompt, temperature/token limits, `TierModelsSelector` (primary/fast/reasoning model tiers), `FallbackModelsField` (ordered fallback chain if primary provider errors), `ResponseStyleEditor` (tone/formatting rules), and `StarterPromptsManager` (suggested prompts consumed by client apps like FinAI).
  4. **Publish:** `ProfilePolicyFooter` saves a draft version or publishes (`publish`) it as the active live configuration.

### Technical Perspective (End-to-End Trace)

- **Frontend (`apps/web/src/features/profiles/`):**
  - Page: `apps/web/src/app/(console)/profiles/page.tsx`
  - Components & Hook: `ProfilesFeature`, `ProfileListPanel`, `ProfileVersionBar`, `ProfilePolicyEditor`, `TierModelsSelector`, `FallbackModelsField`, `ResponseStyleEditor`, `StarterPromptsManager`, `ProfilePolicyFooter`, `useProfileEditor` (`use-profile-editor.ts`), `profile-editor.helpers.ts`
- **Backend (`apps/api/src/modules/profiles/profiles.controller.ts`):**
  - `GET /apps/:appSlug/profiles` — Lists profiles & versions for an app.
  - `POST /apps/:appSlug/profiles` (`@Roles(SUPER_ADMIN, ADMIN, DEVELOPER, OPERATOR)`) — Creates a new profile or version.
  - `PATCH /apps/:appSlug/profiles/:profileSlug/versions/:versionId` — Updates draft policy, tier models, fallbacks, response style, and starter prompts.
  - `PATCH /apps/:appSlug/profiles/:profileSlug/publish` — Promotes a version to live status.
  - `GET /apps/:appSlug/profiles/:profileSlug/starter-prompts` — Public/app-accessible endpoint returning active starter prompts (used by FinAI's AI Advisor welcome screen).
  - `GET` & `POST /apps/:appSlug/profiles/:profileSlug/resolve` — Resolves the live effective model, decrypted provider key reference, fallback chain, and system prompt for AI Gateway (`:8002`) or downstream services.

---

## 3. Live Inference Playground (`/playground`) & AI Gateway (`:8002`)

### User Perspective (Product & UX)

- **Route:** `/playground` (inside `(console)`)
- **User Journey:**
  1. Engineer selects an app + profile (or explicit provider/model), enters a test prompt, and streams a live response.
  2. Displays real-time token streaming via SSE, resolved model/fallback used, latency (ms), and token counts.

### Technical Perspective (End-to-End Trace)

- **Frontend:** `apps/web/src/app/(console)/playground/page.tsx` → `PlaygroundFeature` (`features/playground/playground-feature.tsx`)
- **Gateway (`apps/gateway`, `:8002`):** Resolves profile policy via Control Plane API (`:4002`), decrypts provider credentials, executes provider call with fallback support, streams SSE chunks to the client, and asynchronously emits telemetry to `POST /telemetry/ingest`.

---

## 4. Public Marketing Showcase (`(marketing)`)

All 8 public routes render inside `MarketingShell` (`features/marketing/marketing-shell.tsx`) with `OpenConsoleButton` linking directly into `/overview` (protected by Portal SSO):

- `/` (`MarketingHome`), `/features`, `/ai-gateway`, `/agent-profiles`, `/cost-telemetry`, `/about`, `/privacy-policy`, `/terms-of-service` (`MarketingCapabilityPage`).
