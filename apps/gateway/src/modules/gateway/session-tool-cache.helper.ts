/**
 * @file apps/gateway/src/modules/gateway/session-tool-cache.helper.ts
 * @description 5-minute TTL session cache for idempotent read MCP calls with immediate write invalidation.
 */

import crypto from "node:crypto";
import type { McpToolCallResult, McpToolDefinition } from "./mcp-client.service";

const READ_CACHE_TTL_MS = 5 * 60 * 1_000;
const MAX_READ_CACHE_ENTRIES = 500;

interface CachedToolEntry {
  readonly result: McpToolCallResult;
  readonly expiresAt: number;
}

export class SessionToolReadCache {
  private readonly cache = new Map<string, CachedToolEntry>();

  isReadCacheable(toolName: string, toolMeta?: McpToolDefinition): boolean {
    if (toolMeta?.readOnly === true) return true;
    return (
      toolName.endsWith(".list") || toolName.endsWith(".get") || toolName === "search.everything"
    );
  }

  private buildScopePrefix(conversationId?: string, workspaceId?: string): string {
    return `${conversationId ?? "default"}:${workspaceId ?? "default"}:`;
  }

  private buildKey(
    toolName: string,
    args: Record<string, unknown>,
    conversationId?: string,
    workspaceId?: string,
  ): string {
    const argsHash = crypto
      .createHash("sha256")
      .update(JSON.stringify(args))
      .digest("hex")
      .slice(0, 16);
    return `${this.buildScopePrefix(conversationId, workspaceId)}${toolName}:${argsHash}`;
  }

  get(
    toolName: string,
    args: Record<string, unknown>,
    conversationId?: string,
    workspaceId?: string,
  ): McpToolCallResult | undefined {
    const key = this.buildKey(toolName, args, conversationId, workspaceId);
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return undefined;
    }
    return entry.result;
  }

  set(
    toolName: string,
    args: Record<string, unknown>,
    result: McpToolCallResult,
    conversationId?: string,
    workspaceId?: string,
  ): void {
    if (result.isError) return;
    if (this.cache.size >= MAX_READ_CACHE_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest) this.cache.delete(oldest);
    }
    const key = this.buildKey(toolName, args, conversationId, workspaceId);
    this.cache.set(key, { result, expiresAt: Date.now() + READ_CACHE_TTL_MS });
  }

  invalidateScope(conversationId?: string, workspaceId?: string): void {
    const prefix = this.buildScopePrefix(conversationId, workspaceId);
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }
}
