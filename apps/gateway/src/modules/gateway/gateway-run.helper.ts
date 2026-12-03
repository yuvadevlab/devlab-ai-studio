/**
 * @file apps/gateway/src/modules/gateway/gateway-run.helper.ts
 * @description Execution helpers for building initial messages, running model fallbacks, and emitting final SSE events.
 */

import { StudioAttemptStatus } from "@devlab-ai-studio/shared-types";
import type { ResolvedModelTarget, TelemetryEvent } from "@devlab-ai-studio/validation";
import {
  AgentExecutionStatus,
  AgentRunLogLevel,
  AgentStreamEventType,
  type AgentStreamEvent,
} from "@yuva-devlab/agent-protocol";
import { buildAttemptTelemetryEvent, computeTargetCostUsd } from "./gateway-telemetry.helper";
import { executeToolAwareModelStream, type GatewayChatMessage } from "./llm-tool-stream.executor";

/** Builds the initial LLM chat message list from system prompt, history, and current prompt. */
export function buildInitialGatewayMessages(
  systemPrompt?: string | null,
  history?: Array<{ role: string; content: string }>,
  prompt?: string,
): GatewayChatMessage[] {
  const messages: GatewayChatMessage[] = [];
  if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
  for (const m of history ?? []) {
    messages.push({
      role: m.role.toLowerCase() as "system" | "user" | "assistant",
      content: m.content,
    });
  }
  if (prompt) messages.push({ role: "user", content: prompt });
  return messages;
}

/** Appends an assistant tool-call turn message onto the conversation history. */
export function appendAssistantToolCallMessage(
  messages: GatewayChatMessage[],
  text: string,
  toolCalls: Array<{ id: string; name: string; arguments: Record<string, unknown> }>,
): void {
  messages.push({
    role: "assistant",
    content: text,
    tool_calls: toolCalls.map((tc) => ({
      id: tc.id,
      type: "function",
      function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
    })),
  });
}

/** Executes one LLM turn across primary + fallback targets and records attempt telemetry. */
export async function executeTurnWithFallbacks(params: {
  runId: string;
  targets: ResolvedModelTarget[];
  messages: GatewayChatMessage[];
  tools: Parameters<typeof executeToolAwareModelStream>[1]["tools"];
  temperature: number;
  maxTokens: number;
  signal: AbortSignal;
  emit: (event: AgentStreamEvent) => void;
  publishTelemetry: (event: TelemetryEvent) => void;
  onAttemptError: (target: ResolvedModelTarget, message: string) => void;
}): Promise<{
  turnResult?: Awaited<ReturnType<typeof executeToolAwareModelStream>>;
  usedTarget?: ResolvedModelTarget;
  lastError?: string;
}> {
  let lastError: string | undefined;
  for (let attemptIdx = 0; attemptIdx < params.targets.length; attemptIdx++) {
    const target = params.targets[attemptIdx]!;
    const attemptStart = Date.now();
    params.emit({
      type: AgentStreamEventType.LOG,
      level: AgentRunLogLevel.LLM,
      message: `Starting model turn (${target.provider}/${target.modelId})`,
      detail: `${params.tools.length} tool(s) attached`,
    });
    try {
      const turnResult = await executeToolAwareModelStream(
        target,
        {
          messages: params.messages,
          tools: params.tools,
          temperature: params.temperature,
          maxTokens: params.maxTokens,
        },
        {
          signal: params.signal,
          onDelta: (content) => params.emit({ type: AgentStreamEventType.TOKEN, content }),
          onReasoning: (content) => params.emit({ type: AgentStreamEventType.REASONING, content }),
        },
      );
      params.publishTelemetry(
        buildAttemptTelemetryEvent({
          runId: params.runId,
          target,
          attemptIndex: attemptIdx,
          ttftMs: turnResult.ttftMs,
          latencyMs: Date.now() - attemptStart,
          status: StudioAttemptStatus.SUCCESS,
          tokensIn: turnResult.inputTokens,
          tokensOut: turnResult.outputTokens,
        }),
      );
      return { turnResult, usedTarget: target };
    } catch (err) {
      lastError = (err as Error).message;
      params.publishTelemetry(
        buildAttemptTelemetryEvent({
          runId: params.runId,
          target,
          attemptIndex: attemptIdx,
          latencyMs: Date.now() - attemptStart,
          status: StudioAttemptStatus.ERROR,
          errorCode: lastError.slice(0, 64),
          tokensIn: 0,
          tokensOut: 0,
        }),
      );
      params.onAttemptError(target, lastError);
      params.emit({
        type: AgentStreamEventType.LOG,
        level: AgentRunLogLevel.ERR,
        message: `Model attempt failed (${target.provider}/${target.modelId})`,
        detail: lastError,
      });
      if (params.signal.aborted) break;
    }
  }
  return { lastError };
}

/** Emits final usage/error/status/done SSE events for a completed or failed run. */
export function emitFinalRunStreamEvents(params: {
  runId: string;
  finalSuccess: boolean;
  aborted: boolean;
  lastError: string;
  usedTarget: ResolvedModelTarget;
  totalDurationMs: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCachedTokens: number;
  totalReasoningTokens: number;
  totalToolCalls: number;
  firstTtftMs?: number;
  costUsd: number;
  emit: (event: AgentStreamEvent) => void;
}): void {
  const { emit, runId, usedTarget } = params;
  if (params.finalSuccess && !params.aborted) {
    emit({
      type: AgentStreamEventType.USAGE,
      tokensIn: params.totalInputTokens,
      tokensOut: params.totalOutputTokens,
      cachedTokens: params.totalCachedTokens,
      reasoningTokens: params.totalReasoningTokens,
      totalTokens: params.totalInputTokens + params.totalOutputTokens,
      costUsd: params.costUsd,
      modelId: usedTarget.modelId,
      provider: usedTarget.provider,
      latencyMs: params.totalDurationMs,
      ttftMs: params.firstTtftMs,
      contextWindow: usedTarget.contextWindow,
      contextUsedTokens: params.totalInputTokens,
      toolCallCount: params.totalToolCalls,
    });
    emit({ type: AgentStreamEventType.RUN_STATUS, runId, status: AgentExecutionStatus.COMPLETED });
  } else if (!params.aborted) {
    emit({ type: AgentStreamEventType.ERROR, error: params.lastError });
    emit({ type: AgentStreamEventType.RUN_STATUS, runId, status: AgentExecutionStatus.FAILED });
  }
  emit({ type: AgentStreamEventType.DONE });
}

export { computeTargetCostUsd };

/** Replaces characters disallowed by LLM function-calling APIs (e.g. `.`) with `__`. */
export function sanitizeLlmToolName(rawName: string): string {
  return rawName.replace(/[^a-zA-Z0-9_-]/g, "__");
}

/** Prepares OpenAI-compatible tool definitions, sanitized message history, and reverse name lookup. */
export function prepareOpenAiToolPayload(
  tools: Parameters<typeof executeToolAwareModelStream>[1]["tools"],
  messages: GatewayChatMessage[],
): {
  openAiTools: Array<{
    type: "function";
    function: { name: string; description: string; parameters: Record<string, unknown> };
  }>;
  sanitizedMessages: GatewayChatMessage[];
  sanitizedToOriginalName: Map<string, string>;
} {
  const sanitizedToOriginalName = new Map<string, string>();
  const openAiTools = tools.map((tool) => {
    const safeName = sanitizeLlmToolName(tool.name);
    sanitizedToOriginalName.set(safeName, tool.name);
    return {
      type: "function" as const,
      function: { name: safeName, description: tool.description, parameters: tool.inputSchema },
    };
  });
  const sanitizedMessages = messages.map((msg) =>
    msg.tool_calls
      ? {
          ...msg,
          tool_calls: msg.tool_calls.map((tc) => ({
            ...tc,
            function: { ...tc.function, name: sanitizeLlmToolName(tc.function.name) },
          })),
        }
      : msg,
  );
  return { openAiTools, sanitizedMessages, sanitizedToOriginalName };
}
