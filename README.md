# DevLab AI Studio — Central AI Gateway, Agent Control Plane & Cost Ledger

<p align="center">
  <img src="https://img.shields.io/badge/status-active-brightgreen" alt="Status" />
  <img src="https://img.shields.io/badge/license-MIT-emerald" alt="License" />
  <img src="https://img.shields.io/badge/node-%3E%3D24.16.0-green" alt="Node.js" />
  <img src="https://img.shields.io/badge/pnpm-12.5.1-orange" alt="pnpm" />
  <img src="https://img.shields.io/badge/next.js-15-black" alt="Next.js" />
  <img src="https://img.shields.io/badge/nestjs-11-E0234E" alt="NestJS" />
  <img src="https://img.shields.io/badge/prisma-7-2D3748" alt="Prisma" />
</p>

**DevLab AI Studio** is the centralized AI Gateway, multi-provider LLM router, versioned agent profile registry, and per-tenant cost & telemetry ledger for the Yuva DevLab ecosystem. It routes model traffic for **FinAI** (`fin-ai`) and internal Studio playground sessions while enforcing **DevLab Portal** RS256 SSO, app-access RBAC (`ai-studio`), and tenant isolation (`tenant_id`).

---

## Documentation Index

- **Maintainer:** Yuva DevLab ([yuva.devlab@gmail.com](mailto:yuva.devlab@gmail.com))
- **Architecture & Runbooks:** [`docs/architecture.md`](docs/architecture.md) · [`docs/deployment.md`](docs/deployment.md) · [`docs/adr/0001-portal-auth-and-tenant-isolation.md`](docs/adr/0001-portal-auth-and-tenant-isolation.md)
- **Dual-Lens Features & Screens:** [`docs/features/README.md`](docs/features/README.md) — 100% coverage of every console screen, marketing page, API controller, and Gateway route from both User (UX) and Technical perspectives.
- **App Guides:** [`apps/web/README.md`](apps/web/README.md) · [`apps/api/README.md`](apps/api/README.md) · [`apps/gateway/README.md`](apps/gateway/README.md)
- **Repository:** [Contributing](CONTRIBUTING.md) · [MIT License](LICENSE)
- **Agent Guidelines & Rules:** [AGENTS.md](AGENTS.md) · [`00-core-invariants.md`](.agents/rules/00-core-invariants.md) · [`02-backend-api.md`](.agents/rules/02-backend-api.md) · [`04-testing-standards.md`](.agents/rules/04-testing-standards.md)
- **Specialized Agents (`.agents/agents/`):** [`studio-console.agent.md`](.agents/agents/studio-console.agent.md) · [`control-plane-api.agent.md`](.agents/agents/control-plane-api.agent.md) · [`gateway-router.agent.md`](.agents/agents/gateway-router.agent.md)
- **Ecosystem Siblings:**
  - [DevLab Portal (`devlab-portal`)](https://github.com/yuvadevlab/devlab-portal) — SSO Authority, Tenant/App Registry, M2M Keys
  - [DevLab Shared (`devlab-shared`)](https://github.com/yuvadevlab/devlab-shared) — `@yuva-devlab/auth-client`, `@yuva-devlab/auth-server`, `@yuva-devlab/sdk`, `@yuva-devlab/ui`
  - [FinAI (`fin-ai`)](https://github.com/yuvadevlab/fin-ai) — AI Financial Intelligence consumer app

---

## Live Environment & Port Matrix

| Surface                                   | Local Port | Dev Environment                                         | Production Environment                                 |
| ----------------------------------------- | ---------- | ------------------------------------------------------- | ------------------------------------------------------ |
| **Studio Web Console (`apps/web`)**       | `:3002`    | https://ai-studio-dev-yuvadevlab.vercel.app             | https://ai-studio-yuvadevlab.vercel.app                |
| **Control Plane API (`apps/api`)**        | `:4002`    | `devlab-ai-studio-api-dev-3vk6wlo5vq-as.a.run.app`      | `devlab-ai-studio-api-3vk6wlo5vq-as.a.run.app`         |
| **AI Streaming Gateway (`apps/gateway`)** | `:8002`    | `devlab-ai-studio-gateway-dev-3vk6wlo5vq-as.a.run.app`  | `devlab-ai-studio-gateway-3vk6wlo5vq-as.a.run.app`     |
| **Database (Neon Postgres)**              | `:5432`    | `devlab-ecosystem` / `development` / `devlab_ai_studio` | `devlab-ecosystem` / `production` / `devlab_ai_studio` |

---

## System Architecture

```mermaid
flowchart TD
    Browser["Operator Browser"]
    FinAI["FinAI Consumer (fin-ai)"]
    Portal["DevLab Portal API (:4000)<br/>RS256 JWKS & M2M Keys"]

    subgraph AIStudio["DevLab AI Studio"]
        Web["Studio Web Console<br/>Next.js 15 (:3002)"]
        API["Control Plane API<br/>NestJS 11 (:4002)"]
        Gateway["AI Streaming Gateway<br/>NestJS 11 (:8002)"]
        DB[("Neon PostgreSQL<br/>devlab_ai_studio")]
    end

    Providers["Upstream LLM Providers<br/>(OpenAI, Anthropic, Gemini, Groq, Ollama)"]

    Browser -->|HTTPS| Web
    Web -->|Bearer JWT| API
    Web -->|Playground SSE| Gateway
    FinAI -->|Bearer JWT / M2M dlk_*| Gateway
    FinAI -->|Starter Prompts / Profiles| API
    API -->|Verify JWKS & M2M| Portal
    Gateway -->|Verify JWKS / Profile Fetch| API
    Gateway -->|Chat / Tool Streaming| Providers
    Gateway -->|Batch Telemetry Ingest| API
    API -->|Prisma 7| DB
    Portal -.->|POST /api/v1/apps/sync-portal| API
```

### Key Architectural Guarantees

1. **Dual Auth Guard (`PortalAuthGuard`):**
   - Verifies user RS256 JWTs against `DEVLAB_PORTAL_API_URL/.well-known/jwks.json` using `@yuva-devlab/auth-server` `JwksValidator` (with `kid`-miss refresh cooldown).
   - Verifies machine-to-machine `dlk_*` keys via `GET /api/v1/api-keys/validate` with a 60s SHA-256 cache.
   - Enforces `ai-studio` / `devlab-ai-studio` app access (`hasAppAccess`) and tenant scoping (`tenant_id`).
2. **Envelope Encryption for Provider Credentials:**
   - Upstream provider API keys are encrypted at rest with AES-256-GCM (`STUDIO_MASTER_KEY`) inside `providers`.
3. **Portal App Sync & Backfill:**
   - `GET /api/v1/apps` automatically backfills registered consumer apps from Portal when needed, and `POST /api/v1/apps/sync-portal` receives push updates from Portal's `apps-studio-sync.helper.ts`.
4. **Resilient Telemetry Ingestion:**
   - `apps/gateway` buffers run, attempt, and tool-execution events and flushes them in bounded batches directly to `apps/api` (`POST /api/v1/telemetry/ingest`).

---

## Monorepo Workspace Layout

```text
devlab-ai-studio/
├── apps/
│   ├── web/                    # Next.js 15 Studio Console (:3002, Vercel)
│   ├── api/                    # NestJS 11 Control Plane API (:4002, Cloud Run)
│   └── gateway/                # NestJS 11 SSE LLM Gateway (:8002, Cloud Run)
└── packages/
    ├── database/               # Prisma 7 schema & client (@devlab-ai-studio/database)
    ├── shared-types/           # Routes, enums, server defaults (@devlab-ai-studio/shared-types)
    ├── validation/             # Zod env & DTO schemas (@devlab-ai-studio/validation)
    ├── providers/              # Multi-provider LLM adapters (@devlab-ai-studio/providers)
    ├── profiles/               # Versioned prompt/policy resolution (@devlab-ai-studio/profiles)
    ├── analytics/              # Cost & latency ledger aggregation (@devlab-ai-studio/analytics)
    └── ui/                     # Studio-scoped UI primitives (@devlab-ai-studio/ui)
```

---

## Local Development Quickstart

### Prerequisites

- Node.js `>=24.16.0` and `pnpm@12.5.1`
- [Infisical CLI](https://infisical.com/docs/cli/overview) (`brew install infisical/get-cli/infisical && infisical login`) — repo is pre-linked via `.infisical.json`
- PostgreSQL database (`devlab_ai_studio`)
- Running `devlab-portal` instance (`Web :3000`, `API :4000`) for SSO login

### Setup & Run

```bash
# 1. Install dependencies (auto-generates Prisma client via postinstall)
pnpm install

# 2. Authenticate with Infisical (one-time per machine; zero .env secrets on disk)
infisical login

# 3. Start services with live dev secrets from Infisical
pnpm dev:api      # Control Plane API (:4002)
pnpm dev:gateway  # AI Streaming Gateway (:8002)
pnpm dev:web      # Studio Web Console (:3002)

# Or run with local .env files copied from .env.example:
pnpm dev

# 4. Run full verification suite
pnpm check
```

---

## Core Environment Variables

| Variable                            | Service          | Description                                                                             |
| ----------------------------------- | ---------------- | --------------------------------------------------------------------------------------- |
| `DATABASE_URL`                      | `api`            | Pooled PostgreSQL connection string for `devlab_ai_studio`                              |
| `DEVLAB_PORTAL_API_URL`             | `api`, `gateway` | Portal API URL for JWKS verification & M2M validation (`http://localhost:4000` locally) |
| `STUDIO_MASTER_KEY`                 | `api`            | 64-char hex AES-256-GCM master key for encrypting provider secrets                      |
| `CORS_ALLOWED_ORIGINS`              | `api`, `gateway` | Comma-separated allowed browser origins                                                 |
| `STUDIO_API_URL`                    | `gateway`        | Internal URL of `apps/api` (`http://localhost:4002` locally)                            |
| `NEXT_PUBLIC_DEVLAB_PORTAL_WEB_URL` | `web`            | Portal Web URL for SSO redirects                                                        |
| `NEXT_PUBLIC_DEVLAB_PORTAL_API_URL` | `web`            | Portal API URL for app status/branding checks                                           |
| `NEXT_PUBLIC_STUDIO_API_URL`        | `web`            | Studio Control Plane API URL                                                            |
| `NEXT_PUBLIC_STUDIO_GATEWAY_URL`    | `web`            | Studio AI Gateway URL                                                                   |
| `NEXT_PUBLIC_APP_URL`               | `web`            | Canonical Studio Web origin used for SEO metadata & SSR redirects                       |
