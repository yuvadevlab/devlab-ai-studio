/**
 * @file apps/gateway/src/modules/gateway/llm-tool-stream.helpers.ts
 * @description Tool-name sanitization and parallel SSE tool-call accumulation helpers.
 */

import type { McpToolDefinition } from "./mcp-client.service";

export interface StreamedToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  extraContent?: Record<string, unknown>;
}

export interface RawToolCallAccumulator {
  id: string;
  isPlaceholderId?: boolean;
  name: string;
  argumentsText: string;
  extraContent?: Record<string, unknown>;
}

export interface DeltaToolCallChunk {
  index?: number;
  id?: string;
  function?: { name?: string; arguments?: string };
  extra_content?: Record<string, unknown>;
}

/**
 * Normalizes an MCP tool name to satisfy OpenAI-compatible `^[a-zA-Z0-9_-]{1,64}$` constraints.
 */
export function toApiToolName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
}

/**
 * Builds deterministically sorted OpenAI-compatible tool definitions for KV prefix caching
 * and a reverse lookup map back to canonical MCP tool names.
 */
export function buildOpenAiTools(tools: McpToolDefinition[]) {
  const apiToMcpName = new Map<string, string>();
  const sorted = [...tools].sort((a, b) =>
    toApiToolName(a.name).localeCompare(toApiToolName(b.name)),
  );
  const openAiTools = sorted.map((tool) => {
    const apiName = toApiToolName(tool.name);
    apiToMcpName.set(apiName, tool.name);
    return {
      type: "function" as const,
      function: { name: apiName, description: tool.description, parameters: tool.inputSchema },
    };
  });
  return { openAiTools, apiToMcpName };
}

/**
 * Accumulates streamed `delta.tool_calls` chunks while preventing index collisions
 * across parallel calls and avoiding spurious splits when chunk 0 omits `tc.id`.
 */
export function accumulateToolCallDeltas(
  deltas: DeltaToolCallChunk[],
  toolAcc: Map<string, RawToolCallAccumulator>,
  idToAccKey: Map<string, string>,
): void {
  for (const tc of deltas) {
    const baseKey = String(tc.index ?? 0);
    let accKey = tc.id ? idToAccKey.get(tc.id) : undefined;
    if (!accKey) {
      const atBase = toolAcc.get(baseKey);
      const isDifferentRealId = Boolean(
        tc.id && atBase && !atBase.isPlaceholderId && atBase.id !== tc.id,
      );
      accKey = isDifferentRealId ? `${baseKey}:${tc.id}` : baseKey;
      if (tc.id) idToAccKey.set(tc.id, accKey);
    }
    const existing = toolAcc.get(accKey) ?? {
      id: tc.id ?? `call_${accKey}_${Date.now()}`,
      isPlaceholderId: !tc.id,
      name: "",
      argumentsText: "",
    };
    if (tc.id) {
      existing.id = tc.id;
      existing.isPlaceholderId = false;
    }
    if (tc.function?.name) existing.name += tc.function.name;
    if (tc.function?.arguments) existing.argumentsText += tc.function.arguments;
    if (tc.extra_content) existing.extraContent = tc.extra_content;
    toolAcc.set(accKey, existing);
  }
}

export function parseJsonObject(raw: string): Record<string, unknown> {
  if (!raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : { value: parsed };
  } catch {
    return { raw };
  }
}
