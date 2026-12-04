/**
 * @file apps/gateway/src/common/auth/gateway-auth.guard.ts
 * @description Verifies Portal User JWTs (JWKS), Portal M2M API keys (dlk_*),
 * and Studio consumer app keys (dl_ai_*) on all Gateway endpoints.
 */

import crypto from "node:crypto";
import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { JwksValidator } from "@yuva-devlab/auth-server";
import {
  CRYPTO_CONSTANTS,
  HttpHeader,
  HttpHeaderValue,
  HttpMethod,
} from "@devlab-ai-studio/shared-types";
import type { IncomingMessage } from "node:http";
import { loadGatewayConfig } from "../../config/gateway-config";
import { ProfileCacheService } from "../cache/profile-cache.service";

const PORTAL_M2M_CACHE_TTL_MS = 60_000;
const PORTAL_KEY_PREFIX = "dlk_";

@Injectable()
export class GatewayAuthGuard implements CanActivate {
  private readonly config = loadGatewayConfig();
  private readonly jwks = new JwksValidator({ issuer: this.config.portalApiUrl });
  private readonly m2mCache = new Map<string, number>();

  constructor(private readonly profileCache: ProfileCacheService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<IncomingMessage>();
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith(HttpHeaderValue.BEARER_PREFIX)
      ? authHeader.slice(HttpHeaderValue.BEARER_PREFIX.length).trim()
      : undefined;

    if (!token) {
      throw new UnauthorizedException("Missing authorization token");
    }

    if (token.startsWith(CRYPTO_CONSTANTS.APP_KEY_PREFIX)) {
      await this.verifyStudioAppKey(token);
      return true;
    }

    if (token.startsWith(PORTAL_KEY_PREFIX)) {
      await this.verifyPortalM2mKey(token);
      return true;
    }

    await this.verifyPortalJwt(token);
    return true;
  }

  private async verifyStudioAppKey(token: string): Promise<void> {
    try {
      await this.profileCache.verifyAppKey(token);
    } catch {
      throw new UnauthorizedException("Invalid or inactive consumer app key");
    }
  }

  private async verifyPortalM2mKey(token: string): Promise<void> {
    const hash = crypto.createHash("sha256").update(token).digest("hex");
    const cachedExpiry = this.m2mCache.get(hash);
    if (cachedExpiry && cachedExpiry > Date.now()) {
      return;
    }

    const res = await fetch(`${this.config.portalApiUrl}/api/v1/api-keys/validate`, {
      method: HttpMethod.GET,
      headers: { [HttpHeader.AUTHORIZATION]: `${HttpHeaderValue.BEARER_PREFIX}${token}` },
      signal: AbortSignal.timeout(5_000),
    });

    if (!res.ok) {
      throw new UnauthorizedException("Portal M2M key validation failed");
    }

    const payload = (await res.json()) as {
      valid?: boolean;
      data?: { valid?: boolean };
    };
    const isValid = payload.data?.valid ?? payload.valid ?? false;
    if (!isValid) {
      throw new UnauthorizedException("Invalid or revoked Portal M2M API key");
    }

    this.m2mCache.set(hash, Date.now() + PORTAL_M2M_CACHE_TTL_MS);
  }

  private async verifyPortalJwt(token: string): Promise<void> {
    try {
      await this.jwks.verifyToken(token);
    } catch {
      throw new UnauthorizedException("Invalid or expired DevLab Portal session");
    }
  }
}
