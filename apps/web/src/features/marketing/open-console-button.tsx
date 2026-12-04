"use client";

import { useDevLabAuth } from "@yuva-devlab/auth-client";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Button } from "@devlab-ai-studio/ui";
import { AuthErrorCode, AuthPrompt } from "@/constants/auth.constants";
import { buildPortalLoginUrl, StudioWebRoute } from "@/constants/routes.constants";
import { isJwtExpired } from "@/lib/jwt";
import { hasRawPortalToken, purgePortalSession, readPortalToken } from "@/lib/portal-session";

export interface OpenConsoleButtonProps {
  label: string;
  size?: "sm" | "default" | "lg";
  variant?: "default" | "outline" | "ghost";
  className?: string;
  arrowSize?: number;
}

/**
 * Smart CTA button directing authenticated users to /overview and unauthenticated / session-expired
 * users directly to Portal SSO login with a seamless return redirect to the Studio Console.
 */
export function OpenConsoleButton({
  label,
  size = "default",
  variant = "default",
  className,
  arrowSize = 14,
}: OpenConsoleButtonProps) {
  const { isAuthenticated, token } = useDevLabAuth();
  const router = useRouter();

  const handleLaunch = () => {
    const validContextToken = isAuthenticated && token && !isJwtExpired(token) ? token : null;
    const activeToken = validContextToken ?? readPortalToken();

    if (activeToken) {
      router.push(StudioWebRoute.OVERVIEW);
      return;
    }

    const hadExpiredToken = Boolean(token) || hasRawPortalToken();
    purgePortalSession();
    const redirectUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${StudioWebRoute.OVERVIEW}`
        : StudioWebRoute.OVERVIEW;
    window.location.href = buildPortalLoginUrl({
      redirectUrl,
      ...(hadExpiredToken
        ? { error: AuthErrorCode.SESSION_EXPIRED, prompt: AuthPrompt.LOGIN }
        : {}),
    });
  };

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      className={className}
      onClick={handleLaunch}
    >
      {label} <ArrowUpRight size={arrowSize} />
    </Button>
  );
}
