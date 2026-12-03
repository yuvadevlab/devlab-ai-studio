/**
 * @file apps/gateway/src/modules/gateway/gateway-context.helper.ts
 * @description Extracts scoped MCP request headers from incoming gateway requests.
 */

import { HttpHeader } from "@devlab-ai-studio/shared-types";
import type { McpRequestContext } from "./mcp-client.service";

export function readHeader(
  headers: Record<string, string | undefined>,
  name: string,
): string | undefined {
  return headers[name.toLowerCase()];
}

export function extractMcpContext(
  headers: Record<string, string | undefined>,
  conversationId?: string,
): McpRequestContext {
  return {
    authorization: readHeader(headers, HttpHeader.AUTHORIZATION),
    workspaceId: readHeader(headers, HttpHeader.WORKSPACE_ID),
    requestId: readHeader(headers, HttpHeader.REQUEST_ID),
    correlationId: readHeader(headers, HttpHeader.CORRELATION_ID),
    conversationId: conversationId ?? readHeader(headers, HttpHeader.CONVERSATION_ID),
  };
}
