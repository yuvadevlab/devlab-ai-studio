import crypto from "node:crypto";
import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwksValidator, type JwtPayload } from "@yuva-devlab/auth-server";
import { HttpHeader, HttpHeaderValue, HttpMethod } from "@devlab-ai-studio/shared-types";
import type { IncomingMessage } from "node:http";
import { loadApiConfig } from "../../config/api-config";
import { IS_PUBLIC_KEY } from "./public.decorator";

const PORTAL_M2M_CACHE_TTL_MS = 60_000;
const PORTAL_KEY_PREFIX = "dlk_";

interface AuthenticatedRequest extends IncomingMessage {
  user?: JwtPayload | { m2m: true };
}

/**
 * Verifies RS256 DevLab Portal SSO JWTs (via JWKS) and Portal M2M API keys (`dlk_*`)
 * for Control Plane routes.
 */
@Injectable()
export class PortalAuthGuard implements CanActivate {
  private readonly portalApiUrl: string;
  private readonly validator: JwksValidator;
  private readonly m2mCache = new Map<string, number>();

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
      await this.verifyM2mKey(token);
      request.user = { m2m: true };
      return true;
    }

    try {
      request.user = await this.validator.verifyToken(token);
      return true;
    } catch {
      throw new UnauthorizedException("Invalid or expired DevLab Portal session");
    }
  }

  private async verifyM2mKey(token: string): Promise<void> {
    const hash = crypto.createHash("sha256").update(token).digest("hex");
    const cachedExpiry = this.m2mCache.get(hash);
    if (cachedExpiry && cachedExpiry > Date.now()) {
      return;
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
      data?: { valid?: boolean };
    };
    const isValid = payload.data?.valid ?? payload.valid ?? false;
    if (!isValid) {
      throw new UnauthorizedException("Invalid or revoked Portal M2M API key");
    }

    this.m2mCache.set(hash, Date.now() + PORTAL_M2M_CACHE_TTL_MS);
  }
}
