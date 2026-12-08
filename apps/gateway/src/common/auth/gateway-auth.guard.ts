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
  GatewayCallerType,
  HttpHeader,
  HttpHeaderValue,
  HttpMethod,
  PortalApiRoute,
  SERVER_DEFAULTS,
} from "@devlab-ai-studio/shared-types";
import type { IncomingMessage } from "node:http";
import { loadGatewayConfig } from "../../config/gateway-config";
import { ProfileCacheService } from "../cache/profile-cache.service";

export interface GatewayAuthContext {
  callerType: GatewayCallerType;
  appSlug?: string;
  tenantId?: string | null;
  userId?: string;
}

export interface GatewayAuthenticatedRequest extends IncomingMessage {
  gatewayAuth?: GatewayAuthContext;
}

@Injectable()
export class GatewayAuthGuard implements CanActivate {
  private readonly config = loadGatewayConfig();
  private readonly jwks = new JwksValidator({ issuer: this.config.portalApiUrl });
  private readonly m2mCache = new Map<string, number>();

  constructor(private readonly profileCache: ProfileCacheService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<GatewayAuthenticatedRequest>();
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith(HttpHeaderValue.BEARER_PREFIX)
      ? authHeader.slice(HttpHeaderValue.BEARER_PREFIX.length).trim()
      : undefined;

    if (!token) {
      throw new UnauthorizedException("Missing authorization token");
    }

    if (token.startsWith(CRYPTO_CONSTANTS.APP_KEY_PREFIX)) {
      const verified = await this.verifyStudioAppKey(token);
      req.gatewayAuth = {
        callerType: GatewayCallerType.APP_KEY,
        appSlug: verified.slug,
      };
      return true;
    }

    if (token.startsWith(CRYPTO_CONSTANTS.PORTAL_KEY_PREFIX)) {
      await this.verifyPortalM2mKey(token);
      req.gatewayAuth = { callerType: GatewayCallerType.M2M };
      return true;
    }

    const claims = await this.verifyPortalJwt(token);
    req.gatewayAuth = {
      callerType: GatewayCallerType.USER,
      userId: claims.sub,
      tenantId: claims.tenant_id,
    };
    return true;
  }

  private async verifyStudioAppKey(token: string) {
    try {
      return await this.profileCache.verifyAppKey(token);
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

    const res = await fetch(`${this.config.portalApiUrl}${PortalApiRoute.API_KEYS_VALIDATE}`, {
      method: HttpMethod.GET,
      headers: { [HttpHeader.AUTHORIZATION]: `${HttpHeaderValue.BEARER_PREFIX}${token}` },
      signal: AbortSignal.timeout(SERVER_DEFAULTS.PORTAL_M2M_TIMEOUT_MS),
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

    this.m2mCache.set(hash, Date.now() + SERVER_DEFAULTS.PORTAL_M2M_CACHE_TTL_MS);
  }

  private async verifyPortalJwt(token: string) {
    try {
      return await this.jwks.verifyToken(token);
    } catch {
      throw new UnauthorizedException("Invalid or expired DevLab Portal session");
    }
  }
}
