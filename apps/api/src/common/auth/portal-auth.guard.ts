import crypto from "node:crypto";
import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { hasAppAccess, JwksValidator, type JwtPayload } from "@yuva-devlab/auth-server";
import { HttpHeader, HttpHeaderValue, HttpMethod } from "@devlab-ai-studio/shared-types";
import type { IncomingMessage } from "node:http";
import { loadApiConfig } from "../../config/api-config";
import { IS_PUBLIC_KEY } from "./public.decorator";

const PORTAL_M2M_CACHE_TTL_MS = 60_000;
const PORTAL_KEY_PREFIX = "dlk_";
const STUDIO_APP_ALIASES = ["devlab-ai-studio", "ai-studio"] as const;

interface CachedM2mKey {
  expiresAt: number;
  tenantId?: string | null;
  appId?: string;
  scopes?: readonly string[];
}

interface AuthenticatedRequest extends IncomingMessage {
  user?: JwtPayload | { m2m: true; tenant_id?: string; appId?: string; scopes?: readonly string[] };
}

/**
 * Verifies RS256 DevLab Portal SSO JWTs (via JWKS) and Portal M2M API keys (`dlk_*`)
 * for Control Plane routes.
 */
@Injectable()
export class PortalAuthGuard implements CanActivate {
  private readonly portalApiUrl: string;
  private readonly validator: JwksValidator;
  private readonly m2mCache = new Map<string, CachedM2mKey>();

  constructor(private readonly reflector: Reflector) {
    const { portalApiUrl } = loadApiConfig();
    this.portalApiUrl = portalApiUrl.replace(/\/+$/, "");
    this.validator = new JwksValidator({ issuer: this.portalApiUrl });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = request.headers.authorization;
    const token = authHeader?.startsWith(HttpHeaderValue.BEARER_PREFIX)
      ? authHeader.slice(HttpHeaderValue.BEARER_PREFIX.length).trim()
      : undefined;

    if (!token) {
      throw new UnauthorizedException("Missing DevLab Portal authorization token");
    }

    if (token.startsWith(PORTAL_KEY_PREFIX)) {
      const m2m = await this.verifyM2mKey(token);
      request.user = {
        m2m: true,
        ...(m2m.tenantId ? { tenant_id: m2m.tenantId } : {}),
        ...(m2m.appId ? { appId: m2m.appId } : {}),
        ...(m2m.scopes ? { scopes: m2m.scopes } : {}),
      };
      return true;
    }

    let claims: JwtPayload;
    try {
      claims = await this.validator.verifyToken(token);
    } catch {
      throw new UnauthorizedException("Invalid or expired DevLab Portal session");
    }

    if (!hasAppAccess(claims, STUDIO_APP_ALIASES)) {
      throw new ForbiddenException(
        "Access denied: You do not have permission for DevLab AI Studio",
      );
    }

    request.user = claims;
    return true;
  }

  private async verifyM2mKey(token: string): Promise<CachedM2mKey> {
    const hash = crypto.createHash("sha256").update(token).digest("hex");
    const cached = this.m2mCache.get(hash);
    if (cached && cached.expiresAt > Date.now()) {
      return cached;
    }

    const res = await fetch(`${this.portalApiUrl}/api/v1/api-keys/validate`, {
      method: HttpMethod.GET,
      headers: { [HttpHeader.AUTHORIZATION]: `${HttpHeaderValue.BEARER_PREFIX}${token}` },
      signal: AbortSignal.timeout(5_000),
    });

    if (!res.ok) {
      throw new UnauthorizedException("Portal M2M key validation failed");
    }

    const payload = (await res.json()) as {
      valid?: boolean;
      appId?: string;
      tenantId?: string | null;
      scopes?: readonly string[];
      data?: {
        valid?: boolean;
        appId?: string;
        tenantId?: string | null;
        scopes?: readonly string[];
      };
    };
    const body = payload.data ?? payload;
    if (!body.valid) {
      throw new UnauthorizedException("Invalid or revoked Portal M2M API key");
    }

    const keyScopes = body.scopes ?? [];
    const hasStudioScope =
      !body.appId ||
      STUDIO_APP_ALIASES.includes(body.appId as (typeof STUDIO_APP_ALIASES)[number]) ||
      keyScopes.includes("*") ||
      STUDIO_APP_ALIASES.some(
        (alias) => keyScopes.includes(alias) || keyScopes.includes(`${alias}:*`),
      );
    if (!hasStudioScope) {
      throw new ForbiddenException("M2M API key is not authorized for DevLab AI Studio");
    }

    const entry: CachedM2mKey = {
      expiresAt: Date.now() + PORTAL_M2M_CACHE_TTL_MS,
      tenantId: body.tenantId,
      appId: body.appId,
      scopes: body.scopes,
    };
    this.m2mCache.set(hash, entry);
    return entry;
  }
}
