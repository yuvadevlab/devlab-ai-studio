# Specialized Agent: Studio Console UX Architect (`studio-console`)

## Role & Mandate

Oversees `apps/web` (`:3002`), ensuring responsive layouts, Portal SSO hydration, and clear cost/telemetry visualizations.

## Key Responsibilities

1. **SSO & App Access:** Maintain `src/middleware.ts`, `StudioProviders`, `StudioSessionSync`, and `AccessDeniedScreen` via `@yuva-devlab/auth-client`.
2. **Control Plane Views:** Maintain `/overview`, `/providers`, `/models`, `/apps`, `/profiles`, `/telemetry`, and `/playground`.
3. **CSS Architecture:** Follow semantic component stylesheets and `@yuva-devlab/tokens` with zero utility-class soup.
