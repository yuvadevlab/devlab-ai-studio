/**
 * @file apps/web/src/lib/jwt.ts
 * @description Edge-safe JWT claim decoding and expiration checks without React runtime dependencies.
 * @module @devlab-ai-studio/web/lib/jwt
 */

import type { AuthUser } from "@yuva-devlab/auth-client";

export interface PortalJwtClaims {
  sub?: string;
  id?: string;
  exp?: number;
  email?: string;
  name?: string;
  role?: string;
  roles?: string[];
  apps?: string[];
  tenant_id?: string;
  tenantId?: string;
  tenant_slug?: string;
  tenant_name?: string;
  [key: string]: unknown;
}

/** Decodes JWT claims without signature verification (Edge/SSR/browser safe). */
export function parseJwtClaims(token?: string | null): PortalJwtClaims | null {
  if (!token || typeof token !== "string") return null;
  try {
    const parts = token.trim().split(".");
    if (parts.length !== 3 || !parts[1]) return null;
    const normalized = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const binary = atob(padded);
    const decoded = decodeURIComponent(
      binary
        .split("")
        .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join(""),
    );
    return JSON.parse(decoded) as PortalJwtClaims;
  } catch {
    return null;
  }
}

/** Returns true if a JWT token is missing, malformed, or past its `exp` claim. */
export function isJwtExpired(token?: string | null, bufferSeconds = 10): boolean {
  const claims = parseJwtClaims(token);
  if (!claims) return true;
  if (typeof claims.exp !== "number") return false;
  return Math.floor(Date.now() / 1000) >= claims.exp - bufferSeconds;
}

/** Builds a normalized AuthUser object from a DevLab Portal JWT token. */
export function buildAuthUserFromToken(token: string): AuthUser | null {
  const claims = parseJwtClaims(token);
  const id = claims?.sub || claims?.id;
  if (!claims || !id) return null;

  const email = typeof claims.email === "string" ? claims.email : undefined;
  const name =
    typeof claims.name === "string" ? claims.name : email ? email.split("@")[0] : undefined;
  const roles = Array.isArray(claims.roles)
    ? claims.roles
    : typeof claims.role === "string"
      ? [claims.role]
      : [];

  return {
    id: String(id),
    email,
    name,
    roles,
    apps: Array.isArray(claims.apps) ? claims.apps : undefined,
    tenantId:
      typeof claims.tenant_id === "string"
        ? claims.tenant_id
        : typeof claims.tenantId === "string"
          ? claims.tenantId
          : undefined,
    tenantSlug: typeof claims.tenant_slug === "string" ? claims.tenant_slug : undefined,
    tenantName: typeof claims.tenant_name === "string" ? claims.tenant_name : undefined,
  };
}
