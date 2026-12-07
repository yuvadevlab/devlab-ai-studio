# DevLab AI Studio Web Console (`apps/web`)

Next.js 15 App Router console for managing LLM providers, models, registered consumer apps, versioned agent profiles, telemetry/cost ledgers, and interactive playground runs.

- **Local Port:** `:3002`
- **Dev URL:** https://ai-studio-dev-yuvadevlab.vercel.app
- **Prod URL:** https://ai-studio-yuvadevlab.vercel.app
- **Root Docs:** [`../../README.md`](../../README.md) · [`../../docs/architecture.md`](../../docs/architecture.md)

## Auth & Access Control

- `src/middleware.ts` — Edge SSO via `createDevLabMiddleware` (`@yuva-devlab/auth-client/next`).
- `StudioProviders` & `StudioShell` — `DevLabAuthProvider` with `enforceAppAccess` (`ai-studio`, `devlab-ai-studio`), `StudioSessionSync`, and `AccessDeniedScreen` for unauthorized users.
- `studio-api.ts` — Calls `apps/api` (`:4002`) and `apps/gateway` (`:8002`) with `handleUnauthorizedRedirect` on `401`.

## Commands

```bash
pnpm --filter @devlab-ai-studio/web dev
pnpm --filter @devlab-ai-studio/web typecheck
pnpm --filter @devlab-ai-studio/web lint
pnpm --filter @devlab-ai-studio/web build
```
