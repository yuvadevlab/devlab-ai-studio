/**
 * @file apps/gateway/src/modules/gateway/mcp-client.service.ts
 * @description Streamable HTTP JSON-RPC 2.0 client for discovering and invoking
 * consumer-app MCP tools (e.g. FinAI MCP server) with scoped user/workspace headers.
 */

import { Injectable } from "@nestjs/common";
import { HttpHeader, HttpHeaderValue, HttpMethod } from "@devlab-ai-studio/shared-types";
import { AgentToolCategory } from "@yuva-devlab/agent-protocol";
import { Logger } from "@yuva-devlab/logger";

export interface McpRequestContext {
  authorization?: string;
  workspaceId?: string;
  requestId?: string;
  correlationId?: string;
  conversationId?: string;
}

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  category?: AgentToolCategory;
  readOnly?: boolean;
}

export interface McpContentBlock {
  type: string;
  text?: string;
}

export interface McpToolCallResult {
  isError?: boolean;
  content: McpContentBlock[];
  structuredContent?: Record<string, unknown>;
}

const McpMethod = {
  TOOLS_LIST: "tools/list",
  TOOLS_CALL: "tools/call",
} as const;

const TOOL_CACHE_TTL_MS = 60_000;
const MCP_TIMEOUT_MS = 20_000;

interface CachedToolsEntry {
  tools: McpToolDefinition[];
  expiresAt: number;
}

@Injectable()
export class McpClientService {
  private readonly logger = new Logger(McpClientService.name);
  private readonly toolCache = new Map<string, CachedToolsEntry>();

  async listTools(
    mcpEndpointUrl: string,
    context: McpRequestContext,
  ): Promise<McpToolDefinition[]> {
    const cacheKey = `${mcpEndpointUrl}:${context.workspaceId ?? ""}`;
    const cached = this.toolCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.tools;
    }

    const result = await this.rpcCall<{ tools?: McpToolDefinition[] }>(
      mcpEndpointUrl,
      McpMethod.TOOLS_LIST,
      {},
      context,
    );
    const tools = Array.isArray(result.tools) ? result.tools : [];
    this.toolCache.set(cacheKey, {
      tools,
      expiresAt: Date.now() + TOOL_CACHE_TTL_MS,
    });
    return tools;
  }

  async callTool(
    mcpEndpointUrl: string,
    toolName: string,
    args: Record<string, unknown>,
    context: McpRequestContext,
  ): Promise<McpToolCallResult> {
    return this.rpcCall<McpToolCallResult>(
      mcpEndpointUrl,
      McpMethod.TOOLS_CALL,
      { name: toolName, arguments: args },
      context,
    );
  }

  private async rpcCall<T>(
    mcpEndpointUrl: string,
    method: string,
    params: Record<string, unknown>,
    context: McpRequestContext,
  ): Promise<T> {
    const headers: Record<string, string> = {
      [HttpHeader.CONTENT_TYPE]: HttpHeaderValue.APPLICATION_JSON,
    };
    if (context.authorization) headers[HttpHeader.AUTHORIZATION] = context.authorization;
    if (context.workspaceId) headers[HttpHeader.WORKSPACE_ID] = context.workspaceId;
    if (context.requestId) headers[HttpHeader.REQUEST_ID] = context.requestId;
    if (context.correlationId) headers[HttpHeader.CORRELATION_ID] = context.correlationId;
    if (context.conversationId) headers["x-conversation-id"] = context.conversationId;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), MCP_TIMEOUT_MS);

    try {
      const response = await fetch(mcpEndpointUrl, {
        method: HttpMethod.POST,
        headers,
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          method,
          params,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        this.logger.warn(`[rpcCall] MCP HTTP ${response.status} for ${method}: ${errorText}`);
        throw new Error(`MCP server returned HTTP ${response.status}`);
      }

      const rawPayload = (await response.json()) as {
        result?: T;
        error?: { code: number; message: string };
        data?: {
          jsonrpc?: string;
          result?: T;
          error?: { code: number; message: string };
        };
      };
      const payload =
        rawPayload.data && typeof rawPayload.data === "object" && "jsonrpc" in rawPayload.data
          ? rawPayload.data
          : rawPayload;
      if (payload.error) {
        throw new Error(`MCP error (${payload.error.code}): ${payload.error.message}`);
      }
      if (!payload.result) {
        throw new Error(`MCP response missing result for ${method}`);
      }
      return payload.result;
    } finally {
      clearTimeout(timer);
    }
  }
}
