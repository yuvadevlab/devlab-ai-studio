# Providers & Model Registry (Dual-Lens Spec)

Covers `/providers`, `/models`, `/models/[provider]`, and `ProvidersController` in `devlab-ai-studio`.

> **Back to Index:** [Features Catalog](./README.md) · [Architecture](../architecture.md)

---

## 1. AI Providers Vault (`/providers`)

### User Perspective (Product & UX)

- **Route:** `/providers` (inside `(console)`)
- **Target Personas:** `SUPER_ADMIN`, `ADMIN` (write access); `DEVELOPER` / `OPERATOR` (read-only visibility).
- **User Journey:**
  1. `ProvidersTable` lists configured LLM providers (e.g., OpenAI, Anthropic, Google Gemini, Groq, OpenRouter) with slug, base URL, active status, and masked API key indicator.
  2. Clicking **Add Provider** or editing a row opens `ProviderDrawers`, where an admin enters the provider slug, display name, base URL, and upstream API key.
  3. Keys are write-only in the UI: once saved, only masked metadata is returned; admins can rotate or delete providers at any time.
- **UI States:**
  - **Loading:** Table skeleton while `GET /providers` loads.
  - **RBAC Guard:** Non-admin users (`DEVELOPER`, `OPERATOR`) cannot mutate or delete providers (`@Roles(StudioRole.SUPER_ADMIN, StudioRole.ADMIN)`).
  - **Validation:** Rejects duplicate slugs or malformed URLs.

### Technical Perspective (End-to-End Trace)

- **Frontend (`apps/web/src/features/providers/`):**
  - Page: `apps/web/src/app/(console)/providers/page.tsx`
  - Components: `ProvidersFeature` (`providers-feature.tsx`), `ProvidersTable` (`providers-table.tsx`), `ProviderDrawers` (`provider-drawers.tsx`)
- **Backend (`apps/api/src/modules/providers/providers.controller.ts`):**
  - `GET /providers` — Lists tenant-scoped providers with masked key status (never returns plaintext secret).
  - `POST /providers` (`@Roles(SUPER_ADMIN, ADMIN)`) — Encrypts upstream API key using **AES-256-GCM** (`ENCRYPTION_KEY`) before persisting to PostgreSQL.
  - `PATCH /providers/:slug` (`@Roles(SUPER_ADMIN, ADMIN)`) — Updates provider metadata or re-encrypts a rotated API key.
  - `DELETE /providers/:slug` (`@Roles(SUPER_ADMIN, ADMIN)`) — Removes provider configuration.

---

## 2. Model Catalog (`/models` & `/models/[provider]`)

### User Perspective (Product & UX)

- **Routes:**
  - `/models` — Full cross-provider model catalog.
  - `/models/[provider]` — Pre-filtered view for a specific provider slug (e.g., `/models/gemini`, `/models/openai`).
- **User Journey:**
  1. `ModelsTable` displays each model's ID, provider, tier/capabilities, context window, input/output token pricing, and enabled status.
  2. Admins click **Register Model** or select a row to open `ModelDrawer` to configure model identifiers, pricing metadata, and capabilities so they become selectable in `/profiles` and `/playground`.
- **UI States:** Provider filter tabs, empty state per provider, and admin-only create/delete controls.

### Technical Perspective (End-to-End Trace)

- **Frontend (`apps/web/src/features/models/`):**
  - Pages: `apps/web/src/app/(console)/models/page.tsx`, `apps/web/src/app/(console)/models/[provider]/page.tsx`
  - Components & Helpers: `ModelsFeature` (`models-feature.tsx`), `ModelsTable` (`models-table.tsx`), `ModelDrawer` (`model-drawer.tsx`), `models.helpers.ts`
- **Backend (`apps/api/src/modules/providers/providers.controller.ts`):**
  - `GET /providers/models` — Lists all registered models across providers (or filtered by provider).
  - `POST /providers/models` (`@Roles(SUPER_ADMIN, ADMIN)`) — Registers a new model entry linked to a configured provider.
  - `DELETE /providers/models/:id` (`@Roles(SUPER_ADMIN, ADMIN)`) — Deletes a model from the catalog.
