/**
 * @file apps/gateway/src/modules/gateway/gateway-context.helper.ts
 * @description Extracts scoped MCP request headers from incoming gateway requests.
 */

import { HttpHeader } from "@devlab-ai-studio/shared-types";
import type { McpRequestContext } from "./mcp-client.service";

export function extractMcpContext(
  headers: Record<string, string | undefined>,
  conversationId?: string,
): McpRequestContext {
  return {
    authorization:
      headers["x-user-authorization"] ??
      headers[HttpHeader.AUTHORIZATION.toLowerCase()] ??
      headers[HttpHeader.AUTHORIZATION],
    workspaceId: headers[HttpHeader.WORKSPACE_ID],
    requestId: headers[HttpHeader.REQUEST_ID],
    correlationId: headers[HttpHeader.CORRELATION_ID],
    conversationId: conversationId ?? headers[HttpHeader.CONVERSATION_ID],
  };
}
