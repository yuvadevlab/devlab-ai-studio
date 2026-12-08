/**
 * @file apps/gateway/src/modules/gateway/llm-tool-stream.reader.ts
 * @description OpenAI-compatible SSE stream reader for text, reasoning, tool calls, and token usage.
 */

import { SseProtocol } from "@devlab-ai-studio/shared-types";
import { GATEWAY_LIMITS } from "../../config/gateway.constants";
import {
  accumulateToolCallDeltas,
  parseJsonObject,
  type DeltaToolCallChunk,
  type RawToolCallAccumulator,
  type StreamedToolCall,
} from "./llm-tool-stream.helpers";

export interface StreamReadCallbacks {
  onDelta: (delta: string) => void;
  onReasoning: (reasoning: string) => void;
}

export interface StreamReadResult {
  text: string;
  reasoning: string;
  toolCalls: StreamedToolCall[];
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  reasoningTokens: number;
  totalTokens: number;
  ttftMs?: number;
}

export async function readToolAwareSseStream(
  body: ReadableStream<Uint8Array>,
  apiToMcpName: Map<string, string>,
  startedAt: number,
  callbacks: StreamReadCallbacks,
): Promise<StreamReadResult> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let reasoning = "";
  let ttftMs: number | undefined;
  let inputTokens = 0;
  let outputTokens = 0;
  let cachedTokens = 0;
  let reasoningTokens = 0;
  let totalTokens = 0;
  const toolAcc = new Map<string, RawToolCallAccumulator>();
  const idToAccKey = new Map<string, string>();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith(SseProtocol.DATA_PREFIX)) continue;
        const dataStr = trimmed.slice(SseProtocol.DATA_PREFIX.length).trim();
        if (!dataStr || dataStr === SseProtocol.DONE_SENTINEL) continue;

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(dataStr) as Record<string, unknown>;
        } catch {
          continue;
        }

        if (parsed.error && typeof parsed.error === "object") {
          const errObj = parsed.error as { message?: string; code?: string };
          throw new Error(
            `Model stream error${errObj.code ? ` (${errObj.code})` : ""}: ${errObj.message ?? JSON.stringify(parsed.error).slice(0, GATEWAY_LIMITS.STREAM_ERROR_OBJ_MAX_CHARS)}`,
          );
        }

        const usage = parsed.usage as
          | {
              prompt_tokens?: number;
              completion_tokens?: number;
              total_tokens?: number;
              prompt_tokens_details?: { cached_tokens?: number };
              completion_tokens_details?: { reasoning_tokens?: number };
            }
          | undefined;
        if (usage) {
          inputTokens = usage.prompt_tokens ?? inputTokens;
          outputTokens = usage.completion_tokens ?? outputTokens;
          totalTokens = usage.total_tokens ?? inputTokens + outputTokens;
          cachedTokens = usage.prompt_tokens_details?.cached_tokens ?? cachedTokens;
          reasoningTokens = usage.completion_tokens_details?.reasoning_tokens ?? reasoningTokens;
        }

        const choices = parsed.choices as
          | Array<{
              delta?: {
                content?: string;
                reasoning_content?: string;
                tool_calls?: DeltaToolCallChunk[];
              };
            }>
          | undefined;

        const delta = choices?.[0]?.delta;
        if (!delta) continue;

        if (delta.reasoning_content) {
          if (ttftMs === undefined) ttftMs = Date.now() - startedAt;
          reasoning += delta.reasoning_content;
          callbacks.onReasoning(delta.reasoning_content);
        }

        if (delta.content) {
          if (ttftMs === undefined) ttftMs = Date.now() - startedAt;
          text += delta.content;
          callbacks.onDelta(delta.content);
        }

        if (Array.isArray(delta.tool_calls)) {
          accumulateToolCallDeltas(delta.tool_calls, toolAcc, idToAccKey);
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  const toolCalls: StreamedToolCall[] = Array.from(toolAcc.values())
    .filter((t) => Boolean(t.name))
    .map((t) => ({
      id: t.id,
      name: apiToMcpName.get(t.name) ?? t.name,
      arguments: parseJsonObject(t.argumentsText),
      ...(t.extraContent ? { extraContent: t.extraContent } : {}),
    }));

  return {
    text,
    reasoning,
    toolCalls,
    inputTokens,
    outputTokens,
    cachedTokens,
    reasoningTokens,
    totalTokens: totalTokens || inputTokens + outputTokens,
    ttftMs,
  };
}
