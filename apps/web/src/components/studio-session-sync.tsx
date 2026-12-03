"use client";

import { useEffect } from "react";
import { useDevLabAuth } from "@yuva-devlab/auth-client";
import { buildAuthUserFromToken, isJwtExpired } from "@/lib/jwt";
import { purgePortalSession, readPortalToken } from "@/lib/portal-session";

/**
 * Synchronizes middleware-issued DevLab SSO cookies into DevLabAuthProvider state
 * so client hooks stay hydrated even after middleware strips `?token=` from the URL.
 */
export function StudioSessionSync({ initialToken }: { initialToken?: string | null }) {
  const { isAuthenticated, isLoading, token, login, logout } = useDevLabAuth();

  useEffect(() => {
    if (isLoading) return;

    const validInitial = initialToken && !isJwtExpired(initialToken) ? initialToken : null;
    const validToken = readPortalToken() ?? validInitial;

    if (validToken) {
      if (!isAuthenticated || token !== validToken) {
        const parsedUser = buildAuthUserFromToken(validToken);
        if (parsedUser) {
          login(validToken, parsedUser);
        }
      }
      return;
    }

    if (token && isJwtExpired(token)) {
      purgePortalSession();
      logout();
    }
  }, [initialToken, isAuthenticated, isLoading, login, logout, token]);

  return null;
}
