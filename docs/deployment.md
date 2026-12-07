# DevLab AI Studio — Cloud Deployment & Operations Runbook

**Maintainer:** Yuva DevLab ([yuva.devlab@gmail.com](mailto:yuva.devlab@gmail.com))  
**Related:** [`../README.md`](../README.md) · [`architecture.md`](architecture.md) · [`adr/0001-portal-auth-and-tenant-isolation.md`](adr/0001-portal-auth-and-tenant-isolation.md)

---

## 1. Deployed Infrastructure Matrix

| Component                                     | Dev (`dev` branch)                                             | Production (`main` branch)                                 |
| --------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------- |
| **Studio Web (`apps/web`, Vercel)**           | https://ai-studio-dev-yuvadevlab.vercel.app                    | https://ai-studio-yuvadevlab.vercel.app                    |
| **Control Plane API (`apps/api`, Cloud Run)** | `https://devlab-ai-studio-api-dev-3vk6wlo5vq-as.a.run.app`     | `https://devlab-ai-studio-api-3vk6wlo5vq-as.a.run.app`     |
| **AI Gateway (`apps/gateway`, Cloud Run)**    | `https://devlab-ai-studio-gateway-dev-3vk6wlo5vq-as.a.run.app` | `https://devlab-ai-studio-gateway-3vk6wlo5vq-as.a.run.app` |
| **Neon Postgres (`devlab-ecosystem`)**        | Branch `development` / `devlab_ai_studio`                      | Branch `production` / `devlab_ai_studio`                   |

---

## 2. Cloud Run Environment Variables

### 2.1 Control Plane API (`apps/api`)

| Variable                | Description                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| `DATABASE_URL`          | Pooled Neon PostgreSQL connection string for `devlab_ai_studio`                          |
| `DEVLAB_PORTAL_API_URL` | Must match Portal `OIDC_ISSUER` (`devlab-portal-api-dev-...` or `devlab-portal-api-...`) |
| `STUDIO_MASTER_KEY`     | 64-char hex AES-256-GCM key for encrypting provider secrets                              |
| `CORS_ALLOWED_ORIGINS`  | Comma-separated origins (Portal, FinAI, AI Studio, UI Docs, UI Storybook)                |

### 2.2 AI Streaming Gateway (`apps/gateway`)

| Variable                | Description                                                                      |
| ----------------------- | -------------------------------------------------------------------------------- |
| `STUDIO_API_URL`        | Internal `apps/api` base URL for profile fetch & direct HTTP telemetry ingestion |
| `DEVLAB_PORTAL_API_URL` | Portal API URL for JWKS verification                                             |
| `CORS_ALLOWED_ORIGINS`  | Comma-separated allowed browser origins                                          |

---

## 3. Vercel (`apps/web`) Environment Variables

| Variable                            | `Preview` (`dev` branch)                                       | `Production` (`main` branch)                               |
| ----------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`               | `https://ai-studio-dev-yuvadevlab.vercel.app`                  | `https://ai-studio-yuvadevlab.vercel.app`                  |
| `NEXT_PUBLIC_DEVLAB_PORTAL_WEB_URL` | `https://portal-dev-yuvadevlab.vercel.app`                     | `https://portal-yuvadevlab.vercel.app`                     |
| `NEXT_PUBLIC_DEVLAB_PORTAL_API_URL` | `https://devlab-portal-api-dev-3vk6wlo5vq-as.a.run.app`        | `https://devlab-portal-api-3vk6wlo5vq-as.a.run.app`        |
| `NEXT_PUBLIC_STUDIO_API_URL`        | `https://devlab-ai-studio-api-dev-3vk6wlo5vq-as.a.run.app`     | `https://devlab-ai-studio-api-3vk6wlo5vq-as.a.run.app`     |
| `NEXT_PUBLIC_STUDIO_GATEWAY_URL`    | `https://devlab-ai-studio-gateway-dev-3vk6wlo5vq-as.a.run.app` | `https://devlab-ai-studio-gateway-3vk6wlo5vq-as.a.run.app` |

---

## 4. Database Schema Sync

```bash
export DATABASE_URL="postgresql://..."
pnpm --filter @devlab-ai-studio/database db:push
```
