# ADR 0001: Portal JWKS/M2M Auth & Tenant Isolation in AI Studio

## Status

Accepted (Implemented & Deployed)

## Context

DevLab AI Studio serves both human operators (`apps/web`) and programmatic consumer apps (`fin-ai`, `quant-ai`) across multiple tenants. Sharing raw provider keys or maintaining separate user tables in Studio would duplicate identity management and risk cross-tenant data leakage.

## Decision

1. **Stateless Portal Auth (`PortalAuthGuard`):** `apps/api` verifies user RS256 JWTs via `@yuva-devlab/auth-server` `JwksValidator` against `DEVLAB_PORTAL_API_URL/.well-known/jwks.json` (requiring exact `iss` match) and validates M2M `dlk_*` keys via `GET /api/v1/api-keys/validate`.
2. **App-Access Enforcement:** Both UI (`DevLabAuthProvider` `enforceAppAccess`) and API (`PortalAuthGuard` `hasAppAccess`) require `ai-studio` or `devlab-ai-studio` (or `*` for admins).
3. **Tenant Scoping:** `providers` and `consumer_apps` carry indexed `tenant_id` columns so queries are isolated per tenant.
4. **Portal Sync:** `GET /api/v1/apps` auto-backfills from Portal and `POST /api/v1/apps/sync-portal` receives push updates from Portal.

## Consequences

- Zero password/session tables in `devlab_ai_studio`.
- `OIDC_ISSUER` on `devlab-portal-api` and `DEVLAB_PORTAL_API_URL` on `devlab-ai-studio-api` must always match the same canonical Portal API URL.
