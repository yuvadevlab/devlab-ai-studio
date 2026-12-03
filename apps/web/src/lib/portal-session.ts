/**
 * @file apps/web/src/lib/portal-session.ts
 * @description Browser session token synchronization and purge utilities matching DevLab Portal SSO.
 * @module @devlab-ai-studio/web/lib/portal-session
 */

import { AuthStorageKey } from "@/constants/auth.constants";
import { isJwtExpired } from "./jwt";

/** Reads the SSO JWT token from browser cookies if available. */
export function readCookieToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(
    new RegExp(
      `(?:^|;\\s*)(?:${AuthStorageKey.TOKEN}|${AuthStorageKey.ACCESS_TOKEN_LEGACY})=([^;]+)`,
    ),
  );
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

/** Returns true if any raw (possibly expired) portal token exists in storage or cookies. */
export function hasRawPortalToken(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const fromStorage =
      window.localStorage.getItem(AuthStorageKey.TOKEN) ||
      window.localStorage.getItem(AuthStorageKey.ACCESS_TOKEN_LEGACY);
    if (fromStorage) return true;
  } catch {
    // Ignore storage access errors
  }
  return Boolean(readCookieToken());
}

/**
 * Resolves the active, unexpired portal token across cookies and localStorage.
 * Prioritizes valid middleware-set cookies so fresh SSO callbacks override stale localStorage tokens.
 */
export function readPortalToken(): string | null {
  if (typeof window === "undefined") return null;

  const cookieToken = readCookieToken();
  let storageToken: string | null = null;
  try {
    storageToken =
      window.localStorage.getItem(AuthStorageKey.TOKEN) ||
      window.localStorage.getItem(AuthStorageKey.ACCESS_TOKEN_LEGACY);
  } catch {
    storageToken = null;
  }

  if (cookieToken && !isJwtExpired(cookieToken)) {
    return cookieToken;
  }

  if (storageToken && !isJwtExpired(storageToken)) {
    return storageToken;
  }

  return null;
}

/** Clears all portal session tokens, user metadata, and cookies from browser storage. */
export function purgePortalSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(AuthStorageKey.TOKEN);
    window.localStorage.removeItem(AuthStorageKey.ACCESS_TOKEN_LEGACY);
    window.localStorage.removeItem(AuthStorageKey.USER);
    window.localStorage.setItem(AuthStorageKey.SYNC, "");
    document.cookie = `${AuthStorageKey.TOKEN}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`;
    document.cookie = `${AuthStorageKey.ACCESS_TOKEN_LEGACY}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`;
  } catch {
    // Ignore storage errors in restricted contexts
  }
}
