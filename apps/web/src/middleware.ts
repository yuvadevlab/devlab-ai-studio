/**
 * @file apps/web/src/middleware.ts
 * @description Edge middleware enforcing DevLab Portal SSO session checks and token handoff
 * via `@yuva-devlab/auth-client/next`.
 * @module @devlab-ai-studio/web/middleware
 */

import { NextResponse } from "next/server";
import { createDevLabMiddleware } from "@yuva-devlab/auth-client/next";
import { StudioWebDefaults } from "@/constants/routes.constants";
import { STUDIO_SITE_CONFIG } from "@/constants/seo.constants";

/**
 * Enforces DevLab Portal SSO authentication across Studio Console routes while allowing
 * anonymous visitors and search crawlers on public marketing/SEO routes.
 */
export const middleware = createDevLabMiddleware({
  appId: StudioWebDefaults.PORTAL_APP_ID,
  portalWebUrl: StudioWebDefaults.PORTAL_WEB_URL,
  nextResponse: NextResponse,
  publicRoutes: STUDIO_SITE_CONFIG.PUBLIC_ROUTES,
});

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|opengraph-image|apple-icon|icon\\.svg|manifest\\.webmanifest|robots\\.txt|sitemap\\.xml|.*\\..*).*)",
  ],
};
