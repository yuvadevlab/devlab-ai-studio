/**
 * @file apps/gateway/src/modules/gateway/gateway-auth.helpers.ts
 * @description Ownership and MCP header extraction helpers for GatewayController.
 */

import { ForbiddenException, NotFoundException } from "@nestjs/common";
import {
  CRYPTO_CONSTANTS,
  GatewayCallerType,
  HttpHeader,
  HttpHeaderValue,
} from "@devlab-ai-studio/shared-types";
import type { GatewayAuthenticatedRequest } from "../../common/auth/gateway-auth.guard";
import { loadGatewayConfig } from "../../config/gateway-config";
import type { McpRequestContext } from "./mcp-client.service";
import type { GatewayRunState } from "./run-event-store.service";

export interface FastifyRawReply {
  getHeaders?: () => Record<string, string | string[] | number | undefined>;
  raw: {
    writeHead: (statusCode: number, headers: Record<string, string>) => void;
    write: (chunk: string) => boolean;
    end: () => void;
    on: (event: string, listener: () => void) => void;
  };
}

/** Merges Fastify CORS headers with unbuffered SSE headers for raw HTTP responses. */
export function buildSseHeaders(
  reply: FastifyRawReply,
  requestOrigin?: string,
): Record<string, string> {
  const merged: Record<string, string> = {};
  const existing = reply.getHeaders?.() ?? {};
  for (const [key, value] of Object.entries(existing)) {
    if (value === undefined) continue;
    merged[key.toLowerCase()] = Array.isArray(value) ? value.join(", ") : String(value);
  }
  if (!merged[HttpHeader.ACCESS_CONTROL_ALLOW_ORIGIN] && requestOrigin) {
    const { corsOrigins } = loadGatewayConfig();
    if (corsOrigins.includes(requestOrigin)) {
      merged[HttpHeader.ACCESS_CONTROL_ALLOW_ORIGIN] = requestOrigin;
      merged[HttpHeader.ACCESS_CONTROL_ALLOW_CREDENTIALS] = HttpHeaderValue.TRUE;
      merged[HttpHeader.VARY] = HttpHeaderValue.ORIGIN;
    }
  }
  return {
    ...merged,
    [HttpHeader.CONTENT_TYPE]: HttpHeaderValue.SSE_CONTENT_TYPE,
    [HttpHeader.CACHE_CONTROL]: HttpHeaderValue.SSE_CACHE_CONTROL,
    [HttpHeader.CONNECTION]: HttpHeaderValue.KEEP_ALIVE,
    [HttpHeader.ACCEL_BUFFERING]: HttpHeaderValue.NO,
  };
}

/** Asserts that an app_key caller matches the requested `appSlug`. */
export function assertGatewayAppAccess(req: GatewayAuthenticatedRequest, appSlug: string): void {
  const auth = req.gatewayAuth;
  if (auth?.callerType === GatewayCallerType.APP_KEY && auth.appSlug && auth.appSlug !== appSlug) {
    throw new ForbiddenException("Consumer app key is not authorized for this application");
  }
}

/** Looks up a run and asserts caller ownership (`app_key` matches `run.appSlug`). */
export function assertGatewayRunAccess(
  req: GatewayAuthenticatedRequest,
  run: GatewayRunState | undefined,
  runId: string,
): GatewayRunState {
  if (!run) {
    throw new NotFoundException(`Run "${runId}" not found`);
  }
  assertGatewayAppAccess(req, run.appSlug);
  return run;
}

/** Extracts user-scoped MCP headers without forwarding Gateway M2M/app keys upstream. */
export function extractSafeMcpContext(
  headers: Record<string, string | undefined>,
  conversationId?: string,
): McpRequestContext {
  const userAuth = headers[HttpHeader.USER_AUTHORIZATION];
  const rawAuth = headers[HttpHeader.AUTHORIZATION_LOWER] ?? headers[HttpHeader.AUTHORIZATION];
  const isGatewaySecret =
    rawAuth?.includes(CRYPTO_CONSTANTS.APP_KEY_PREFIX) ||
    rawAuth?.includes(CRYPTO_CONSTANTS.PORTAL_KEY_PREFIX);

  return {
    authorization: userAuth ?? (isGatewaySecret ? undefined : rawAuth),
    workspaceId: headers[HttpHeader.WORKSPACE_ID],
    requestId: headers[HttpHeader.REQUEST_ID],
    correlationId: headers[HttpHeader.CORRELATION_ID],
    conversationId: conversationId ?? headers[HttpHeader.CONVERSATION_ID],
  };
}
