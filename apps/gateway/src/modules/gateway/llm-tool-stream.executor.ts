/**
 * @file apps/gateway/src/modules/gateway/llm-tool-stream.executor.ts
 * @description Executes streaming LLM completions with OpenAI-compatible tool calling
 * and detailed token usage (cached + reasoning tokens). Falls back to `@yuva-devlab/ai-client`
 * (`executeModelStream`) when no tools are provided.
 */

import type { ResolvedModelTarget } from "@devlab-ai-studio/validation";
import { HttpHeader, HttpHeaderValue, HttpMethod } from "@devlab-ai-studio/shared-types";
import { executeModelStream } from "./llm-stream.executor";
import type { McpToolDefinition } from "./mcp-client.service";
import {
  accumulateToolCallDeltas,
  buildOpenAiTools,
  parseJsonObject,
  toApiToolName,
  type DeltaToolCallChunk,
  type RawToolCallAccumulator,
  type StreamedToolCall,
} from "./llm-tool-stream.helpers";

export type { StreamedToolCall };

export interface GatewayChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
    extra_content?: Record<string, unknown>;
  }>;
}

export interface ToolAwareStreamCallbacks {
  onDelta: (delta: string) => void;
  onReasoning: (reasoning: string) => void;
  signal: AbortSignal;
}

export interface ToolAwareStreamResult {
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

function isAnthropicNativeEndpoint(baseUrl: string): boolean {
  return baseUrl.includes("api.anthropic.com");
}

export async function executeToolAwareModelStream(
  target: ResolvedModelTarget,
  params: {
    messages: GatewayChatMessage[];
    tools: McpToolDefinition[];
    temperature: number;
    maxTokens: number;
  },
  callbacks: ToolAwareStreamCallbacks,
): Promise<ToolAwareStreamResult> {
  if (params.tools.length === 0 || isAnthropicNativeEndpoint(target.baseUrl)) {
    const systemPrompt = params.messages.find((m) => m.role === "system")?.content ?? "";
    const nonSystem = params.messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({ role: m.role, content: m.content }));

    let text = "";
    let reasoning = "";
    const result = await executeModelStream({
      target,
      systemPrompt,
      messages: nonSystem,
      temperature: params.temperature,
      maxTokens: params.maxTokens,
      signal: callbacks.signal,
      onToken: (delta) => {
        text += delta;
        callbacks.onDelta(delta);
      },
      onReasoning: (chunk) => {
        reasoning += chunk;
        callbacks.onReasoning(chunk);
      },
    });

    return {
      text,
      reasoning,
      toolCalls: [],
      inputTokens: result.tokensIn,
      outputTokens: result.tokensOut,
      cachedTokens: 0,
      reasoningTokens: 0,
      totalTokens: result.tokensIn + result.tokensOut,
      ttftMs: result.ttftMs,
    };
  }

  const startedAt = Date.now();
  let ttftMs: number | undefined;
  const endpoint = `${target.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const headers: Record<string, string> = {
    [HttpHeader.CONTENT_TYPE]: HttpHeaderValue.APPLICATION_JSON,
  };
  if (target.apiKey) {
    headers[HttpHeader.AUTHORIZATION] = `${HttpHeaderValue.BEARER_PREFIX}${target.apiKey}`;
  }

  const { openAiTools, apiToMcpName } = buildOpenAiTools(params.tools);

  const serializedMessages = params.messages.map((msg) => {
    if (!msg.tool_calls?.length) return msg;
    return {
      ...msg,
      tool_calls: msg.tool_calls.map((tc) => ({
        ...tc,
        function: { ...tc.function, name: toApiToolName(tc.function.name) },
      })),
    };
  });

  const response = await fetch(endpoint, {
    method: HttpMethod.POST,
    headers,
    signal: callbacks.signal,
    body: JSON.stringify({
      model: target.modelId,
      messages: serializedMessages,
      tools: openAiTools,
      tool_choice: "auto",
      temperature: params.temperature,
      max_tokens: params.maxTokens,
      stream: true,
      stream_options: { include_usage: true },
    }),
  });

  if (!response.ok || !response.body) {
    const errBody = await response.text().catch(() => "");
    throw new Error(`Model stream HTTP ${response.status}: ${errBody.slice(0, 300)}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let reasoning = "";
  let inputTokens = 0;
  let outputTokens = 0;
  let cachedTokens = 0;
  let reasoningTokens = 0;
  let totalTokens = 0;
  const toolAcc = new Map<string, RawToolCallAccumulator>();
  const idToAccKey = new Map<string, string>();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const dataStr = trimmed.slice(5).trim();
      if (!dataStr || dataStr === "[DONE]") continue;

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(dataStr) as Record<string, unknown>;
      } catch {
        continue;
      }

      if (parsed.error && typeof parsed.error === "object") {
        const errObj = parsed.error as { message?: string; code?: string };
        throw new Error(
          `Model stream error${errObj.code ? ` (${errObj.code})` : ""}: ${errObj.message ?? JSON.stringify(parsed.error).slice(0, 200)}`,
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
              tool_calls?: Array<{
                index?: number;
                id?: string;
                function?: { name?: string; arguments?: string };
                extra_content?: Record<string, unknown>;
              }>;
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
        accumulateToolCallDeltas(delta.tool_calls as DeltaToolCallChunk[], toolAcc, idToAccKey);
      }
    }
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
