/**
 * @file apps/web/src/lib/server-auth.ts
 * @description Server-side helper reading validated DevLab Portal SSO cookies in Next.js App Router.
 * @module @devlab-ai-studio/web/lib/server-auth
 */

import { cookies } from "next/headers";
import { AuthStorageKey } from "@/constants/auth.constants";
import { isJwtExpired } from "./jwt";

export interface ServerAuth {
  token: string;
}

/**
 * Reads the active, unexpired auth token from incoming request cookies.
 * Returns null if cookies are missing or the JWT is expired.
 */
export async function getServerAuth(): Promise<ServerAuth | null> {
  const cookieStore = await cookies();
  const token =
    cookieStore.get(AuthStorageKey.TOKEN)?.value ||
    cookieStore.get(AuthStorageKey.ACCESS_TOKEN_LEGACY)?.value;

  if (!token || isJwtExpired(token)) {
    return null;
  }

  return { token };
}
