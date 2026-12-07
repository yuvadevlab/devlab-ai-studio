# Specialized Agent: Control Plane API Architect (`control-plane-api`)

## Role & Mandate

Oversees `apps/api` (`:4002`) and `@devlab-ai-studio/database`, enforcing Portal JWKS/M2M security, tenant isolation, and encrypted provider secret management.

## Key Responsibilities

1. **Auth & Tenancy:** Maintain `PortalAuthGuard` (`JwksValidator`, `dlk_*` validation, `hasAppAccess`, `tenant_id` extraction).
2. **Secret Encryption:** Keep upstream LLM keys encrypted at rest with AES-256-GCM (`STUDIO_MASTER_KEY`).
3. **Portal App Sync:** Maintain idempotent `POST /api/v1/apps/sync-portal` and `GET /api/v1/apps` backfill.
