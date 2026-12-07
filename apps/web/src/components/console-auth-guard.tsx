"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { useDevLabAuth } from "@yuva-devlab/auth-client";
import { LoadingState } from "@devlab-ai-studio/ui";
import { AuthErrorCode, AuthPrompt } from "@/constants/auth.constants";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import { buildPortalLoginUrl } from "@/constants/routes.constants";
import { buildAuthUserFromToken, isJwtExpired } from "@/lib/jwt";
import { hasRawPortalToken, purgePortalSession, readPortalToken } from "@/lib/portal-session";

export interface ConsoleAuthGuardProps {
  initialToken?: string | null;
  children: ReactNode;
}

const subscribeNoop = () => () => {};

/**
 * Client-side guard for the (console) route group.
 * Hydrates DevLabAuthProvider from SSR/middleware cookies when present so fresh SSO handoffs
 * do not bounce back to Portal login, and redirects unauthenticated/expired sessions cleanly.
 */
export function ConsoleAuthGuard({ initialToken = null, children }: ConsoleAuthGuardProps) {
  const { isAuthenticated, isLoading, token, login } = useDevLabAuth();
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  const validContextToken = token && !isJwtExpired(token) ? token : null;
  const validInitialToken = initialToken && !isJwtExpired(initialToken) ? initialToken : null;
  const activeToken = mounted
    ? (readPortalToken() ?? validContextToken ?? validInitialToken)
    : validInitialToken;

  useEffect(() => {
    if (!mounted || isLoading) return;

    if (activeToken) {
      if (!isAuthenticated || token !== activeToken) {
        const parsedUser = buildAuthUserFromToken(activeToken);
        if (parsedUser) {
          login(activeToken, parsedUser);
        }
      }
      return;
    }

    const hadExpiredToken = Boolean(token) || hasRawPortalToken();
    purgePortalSession();
    window.location.href = buildPortalLoginUrl({
      redirectUrl: window.location.href,
      ...(hadExpiredToken
        ? { error: AuthErrorCode.SESSION_EXPIRED, prompt: AuthPrompt.LOGIN }
        : {}),
    });
  }, [mounted, isLoading, activeToken, isAuthenticated, token, login]);

  if (!mounted || !activeToken) {
    return (
      <div className="studio-guard-loading">
        <LoadingState message={STUDIO_WEB_COPY.COMMON.LOADING} />
      </div>
    );
  }

  return <>{children}</>;
}
