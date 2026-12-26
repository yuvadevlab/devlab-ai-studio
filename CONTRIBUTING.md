# Contributing to DevLab AI Studio

Thank you for helping improve DevLab AI Studio. This guide covers the repository's local setup, contribution workflow, and quality checks.

## Prerequisites

- Node.js `>=24.16.0`
- `pnpm@12.5.1`
- Infisical CLI access for development secrets
- Access to the development database and a local DevLab Portal instance for SSO flows

## Set up and run

```bash
pnpm install
infisical login
pnpm dev:infisical
```

The Infisical command starts the API, AI Gateway, and web console with development configuration. To run a single service, use `pnpm dev:api`, `pnpm dev:gateway`, or `pnpm dev:web`.

Keep credentials in the approved secret store. Do not commit credentials, production data, or local environment files.

## Engineering guidelines

- Route model inference through the AI Streaming Gateway; keep provider integrations and credentials within this service.
- Preserve Portal authentication, app-access checks, and tenant isolation when changing API or Gateway behavior.
- Keep package responsibilities and dependency boundaries consistent with the workspace layout.
- Add or update tests when changing behavior.

## Branches and commits

Open pull requests against `main` from a focused branch, using prefixes such as `feat/`, `fix/`, `docs/`, or `chore/`. Use Conventional Commit messages, for example:

```text
feat(gateway): add provider adapter
fix(auth): preserve tenant scope
docs(readme): clarify local setup
```

## Quality checks

Run the relevant checks before requesting review:

```bash
pnpm check
pnpm build
pnpm format:check
```

In the pull request description, summarize the change and list the checks you ran.
