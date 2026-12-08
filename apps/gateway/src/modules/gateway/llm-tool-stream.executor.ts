/**
 * @file apps/gateway/src/modules/gateway/llm-tool-stream.executor.ts
 * @description Executes streaming LLM completions with OpenAI-compatible tool calling
 * and detailed token usage (cached + reasoning tokens). Falls back to `@yuva-devlab/ai-client`
 * (`executeModelStream`) when no tools are provided.
 */

import type { ResolvedModelTarget } from "@devlab-ai-studio/validation";
import {
  HttpHeader,
  HttpHeaderValue,
  HttpMethod,
  ProviderSlug,
} from "@devlab-ai-studio/shared-types";
import {
  GATEWAY_LIMITS,
  OpenAiProtocol,
  PROVIDER_HOST_PATTERNS,
} from "../../config/gateway.constants";
import { executeModelStream } from "./llm-stream.executor";
import type { McpToolDefinition } from "./mcp-client.service";
import { buildOpenAiTools, toApiToolName, type StreamedToolCall } from "./llm-tool-stream.helpers";
import { readToolAwareSseStream } from "./llm-tool-stream.reader";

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
  return baseUrl.includes(PROVIDER_HOST_PATTERNS.ANTHROPIC_HOST);
}

export async function executeToolAwareModelStream(
  target: ResolvedModelTarget,
  params: {
    messages: GatewayChatMessage[];
    tools: McpToolDefinition[];
    temperature: number;
    maxTokens: number;
    promptCacheKey?: string;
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
  const endpoint = `${target.baseUrl.replace(/\/+$/, "")}${OpenAiProtocol.CHAT_COMPLETIONS_PATH}`;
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

  const combinedSignal = AbortSignal.any([
    callbacks.signal,
    AbortSignal.timeout(GATEWAY_LIMITS.LLM_STREAM_TIMEOUT_MS),
  ]);

  const response = await fetch(endpoint, {
    method: HttpMethod.POST,
    headers,
    signal: combinedSignal,
    body: JSON.stringify({
      model: target.modelId,
      messages: serializedMessages,
      tools: openAiTools,
      tool_choice: OpenAiProtocol.TOOL_CHOICE_AUTO,
      temperature: params.temperature,
      max_tokens: params.maxTokens,
      stream: true,
      stream_options: { include_usage: true },
      ...(target.provider.toLowerCase() === ProviderSlug.OPENAI && params.promptCacheKey
        ? { prompt_cache_key: params.promptCacheKey }
        : {}),
    }),
  });

  if (!response.ok || !response.body) {
    const errBody = await response.text().catch(() => "");
    throw new Error(
      `Model stream HTTP ${response.status}: ${errBody.slice(0, GATEWAY_LIMITS.STREAM_ERROR_BODY_MAX_CHARS)}`,
    );
  }

  return readToolAwareSseStream(response.body, apiToMcpName, startedAt, callbacks);
}
