# DevLab AI Studio — Dual-Lens Features & Screens Catalog

This catalog documents **100% of DevLab AI Studio's console screens, public marketing pages, Control Plane API endpoints (`:4002`), and AI Gateway (`:8002`)** through two complementary lenses:

1. **User Perspective (Product & UX):** Route URL, target persona/roles, step-by-step user journey, interactive drawers/editors, and UI states (loading, empty, validation, `403 AccessDeniedScreen`).
2. **Technical Perspective (End-to-End Trace):** Next.js App Router page → React feature module & hooks → NestJS Control Plane API (`apps/api`) or AI Gateway (`apps/gateway`) → `PortalAuthGuard` / `RolesGuard` → Neon PostgreSQL (`Prisma`) + AES-256-GCM Vault, plus Mermaid sequence diagrams.

> **Author & Contact:** [Yuva DevLab](mailto:yuva.devlab@gmail.com) (`yuva.devlab@gmail.com`)  
> **Related Docs:** [Root README](../../README.md) · [Architecture](../architecture.md) · [Deployment](../deployment.md) · [ADR 0001](../adr/0001-portal-auth-and-tenant-isolation.md) · [Web](../../apps/web/README.md) · [API](../../apps/api/README.md) · [Gateway](../../apps/gateway/README.md)

---

## Feature Specification Modules

| Module                                                | Covered Routes & Endpoints                                                                                 | Spec Document                                                        |
| :---------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------- |
| **Overview & Cost/Latency Telemetry**                 | `/overview`, `/telemetry`, `/apps/:appSlug/analytics/*`, `/telemetry/ingest`                               | [overview-and-telemetry.md](./overview-and-telemetry.md)             |
| **Providers & Model Registry**                        | `/providers`, `/models`, `/models/[provider]`, `/providers/*`                                              | [providers-and-models.md](./providers-and-models.md)                 |
| **Registered Apps, Profiles, Playground & Marketing** | `/apps`, `/profiles`, `/playground`, `/apps/*`, `/profiles/*`, Gateway `:8002`, all 8 `(marketing)` routes | [apps-profiles-and-playground.md](./apps-profiles-and-playground.md) |

---

## Complete Route & Role Matrix

### Console Routes (`(console)`)

| Route                | Feature Component                                            | Allowed Write Roles                             | Read Access                     | Spec                                                                 |
| :------------------- | :----------------------------------------------------------- | :---------------------------------------------- | :------------------------------ | :------------------------------------------------------------------- |
| `/overview`          | `OverviewFeature`                                            | N/A (read-only KPIs)                            | Portal SSO + `ai-studio` access | [overview-and-telemetry.md](./overview-and-telemetry.md)             |
| `/providers`         | `ProvidersFeature`, `ProvidersTable`, `ProviderDrawers`      | `SUPER_ADMIN`, `ADMIN`                          | Portal SSO + `ai-studio` access | [providers-and-models.md](./providers-and-models.md)                 |
| `/models`            | `ModelsFeature`, `ModelsTable`, `ModelDrawer`                | `SUPER_ADMIN`, `ADMIN`                          | Portal SSO + `ai-studio` access | [providers-and-models.md](./providers-and-models.md)                 |
| `/models/[provider]` | `ModelsFeature` (provider-filtered)                          | `SUPER_ADMIN`, `ADMIN`                          | Portal SSO + `ai-studio` access | [providers-and-models.md](./providers-and-models.md)                 |
| `/apps`              | `AppsFeature`, `AppsTable`, `AppDrawer`                      | `SUPER_ADMIN`, `ADMIN`, `DEVELOPER`, `OPERATOR` | Portal SSO + `ai-studio` access | [apps-profiles-and-playground.md](./apps-profiles-and-playground.md) |
| `/profiles`          | `ProfilesFeature`, `ProfileListPanel`, `ProfilePolicyEditor` | `SUPER_ADMIN`, `ADMIN`, `DEVELOPER`, `OPERATOR` | Portal SSO + `ai-studio` access | [apps-profiles-and-playground.md](./apps-profiles-and-playground.md) |
| `/telemetry`         | `TelemetryFeature`                                           | N/A (analytics & feedback)                      | Portal SSO + `ai-studio` access | [overview-and-telemetry.md](./overview-and-telemetry.md)             |
| `/playground`        | `PlaygroundFeature`                                          | Any authorized operator/developer               | Portal SSO + `ai-studio` access | [apps-profiles-and-playground.md](./apps-profiles-and-playground.md) |

### Public Marketing Routes (`(marketing)`)

| Route               | Component                 | Purpose                                                           |
| :------------------ | :------------------------ | :---------------------------------------------------------------- |
| `/`                 | `MarketingHome`           | AI Control Plane & Unified Gateway overview                       |
| `/features`         | `MarketingCapabilityPage` | Full capability matrix (providers, profiles, telemetry, security) |
| `/ai-gateway`       | `MarketingCapabilityPage` | Multi-provider routing, SSE streaming, and fallback architecture  |
| `/agent-profiles`   | `MarketingCapabilityPage` | Versioned prompt policies, tier routing, and starter prompts      |
| `/cost-telemetry`   | `MarketingCapabilityPage` | Per-app token, cost, latency, and feedback observability          |
| `/about`            | `MarketingCapabilityPage` | Engineering philosophy & author contact (`yuva.devlab@gmail.com`) |
| `/privacy-policy`   | `MarketingCapabilityPage` | Privacy and data governance policy                                |
| `/terms-of-service` | `MarketingCapabilityPage` | Terms of service                                                  |
