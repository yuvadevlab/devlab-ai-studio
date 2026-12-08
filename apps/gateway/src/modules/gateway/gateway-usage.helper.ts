/**
 * @file apps/gateway/src/modules/gateway/gateway-usage.helper.ts
 * @description Builds normalized `AgentStreamEventType.USAGE` frames and cost summaries for gateway runs.
 */

import {
  CATALOG_BOUNDS,
  StudioRunStatus,
  TelemetryEventType,
} from "@devlab-ai-studio/shared-types";
import type { ResolvedModelTarget } from "@devlab-ai-studio/validation";
import {
  AgentExecutionStatus,
  AgentStreamEventType,
  LlmRole,
  type AgentStreamEvent,
} from "@yuva-devlab/agent-protocol";
import { GATEWAY_LIMITS, OpenAiProtocol } from "../../config/gateway.constants";

/** Computes cumulative token cost (with cached-token discount), duration, and the `USAGE` SSE event. */
export function buildGatewayUsageEvent(params: {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCachedTokens: number;
  totalReasoningTokens: number;
  usedTarget: ResolvedModelTarget;
  startedAt: number;
  firstTtftMs?: number;
  totalToolCalls: number;
}): {
  event: AgentStreamEvent;
  costUsd: number;
  durationMs: number;
  cachedTokens: number;
  ttftMs?: number;
} {
  const {
    totalInputTokens,
    totalOutputTokens,
    totalCachedTokens,
    totalReasoningTokens,
    usedTarget,
    startedAt,
    firstTtftMs,
    totalToolCalls,
  } = params;
  const durationMs = Date.now() - startedAt;
  const effectiveInputRate = Math.max(
    usedTarget.inputCostPer1M,
    CATALOG_BOUNDS.MIN_PLATFORM_COST_PER_1M,
  );
  const effectiveOutputRate = Math.max(
    usedTarget.outputCostPer1M,
    CATALOG_BOUNDS.MIN_PLATFORM_COST_PER_1M,
  );
  const billableCachedTokens = Math.min(totalCachedTokens, totalInputTokens);
  const uncachedInputTokens = Math.max(0, totalInputTokens - billableCachedTokens);
  const cachedInputDiscountFactor = 0.25;
  const costUsd =
    (uncachedInputTokens / CATALOG_BOUNDS.TOKENS_PER_MILLION) * effectiveInputRate +
    (billableCachedTokens / CATALOG_BOUNDS.TOKENS_PER_MILLION) *
      effectiveInputRate *
      cachedInputDiscountFactor +
    (totalOutputTokens / CATALOG_BOUNDS.TOKENS_PER_MILLION) * effectiveOutputRate;

  return {
    costUsd,
    durationMs,
    cachedTokens: totalCachedTokens,
    ttftMs: firstTtftMs,
    event: {
      type: AgentStreamEventType.USAGE,
      tokensIn: totalInputTokens,
      tokensOut: totalOutputTokens,
      cachedTokens: totalCachedTokens,
      reasoningTokens: totalReasoningTokens,
      totalTokens: totalInputTokens + totalOutputTokens,
      costUsd,
      modelId: usedTarget.modelId,
      provider: usedTarget.provider,
      latencyMs: durationMs,
      ttftMs: firstTtftMs,
      contextWindow: usedTarget.contextWindow,
      contextUsedTokens: totalInputTokens,
      toolCallCount: totalToolCalls,
    },
  };
}

/** Builds initial system + history + prompt message array for a Gateway run. */
export function buildInitialGatewayMessages(params: {
  systemPrompt?: string | null;
  styleDirective?: string | null;
  history?: Array<{ role: string; content: string }>;
  prompt?: string | null;
}): Array<{ role: "system" | "user" | "assistant" | "tool"; content: string }> {
  const messages: Array<{ role: "system" | "user" | "assistant" | "tool"; content: string }> = [];
  const fullSystemPrompt = [params.systemPrompt, params.styleDirective]
    .filter(Boolean)
    .join("\n\n");
  if (fullSystemPrompt) messages.push({ role: "system", content: fullSystemPrompt });
  for (const m of params.history ?? []) {
    messages.push({
      role: m.role.toLowerCase() as "system" | "user" | "assistant",
      content: m.content,
    });
  }
  if (params.prompt) messages.push({ role: "user", content: params.prompt });
  return messages;
}

/** Formats an assistant tool-call turn message for OpenAI-compatible conversation history. */
export function buildAssistantToolCallMessage(
  text: string,
  toolCalls: Array<{
    id: string;
    name: string;
    arguments: Record<string, unknown>;
    extraContent?: Record<string, unknown>;
  }>,
) {
  return {
    role: LlmRole.ASSISTANT,
    content: text,
    tool_calls: toolCalls.map((tc) => ({
      id: tc.id,
      type: OpenAiProtocol.TOOL_TYPE_FUNCTION,
      function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
      ...(tc.extraContent ? { extra_content: tc.extraContent } : {}),
    })),
  };
}

/** Emits standard ERROR, FAILED RUN_STATUS, and DONE events when a run aborts before completion. */
export function emitRunFailureAndDone(
  runId: string,
  error: string,
  emit: (event: AgentStreamEvent) => void,
): void {
  emit({ type: AgentStreamEventType.ERROR, error });
  emit({ type: AgentStreamEventType.RUN_STATUS, runId, status: AgentExecutionStatus.FAILED });
  emit({ type: AgentStreamEventType.DONE });
}

/** Emits final SSE status/usage events and builds the `RUN_RECORDED` telemetry payload. */
export function finalizeGatewayRun(params: {
  runId: string;
  appId: string;
  profileId: string;
  profileVersion: number;
  userId: string;
  finalSuccess: boolean;
  aborted: boolean;
  lastError: string;
  usageSummary: ReturnType<typeof buildGatewayUsageEvent>;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalReasoningTokens: number;
  emit: (event: AgentStreamEvent) => void;
}) {
  const { runId, finalSuccess, aborted, lastError, usageSummary, emit } = params;
  if (finalSuccess && !aborted) {
    emit(usageSummary.event);
    emit({
      type: AgentStreamEventType.RUN_STATUS,
      runId,
      status: AgentExecutionStatus.COMPLETED,
    });
  } else if (!aborted) {
    emit({ type: AgentStreamEventType.ERROR, error: lastError });
    emit({ type: AgentStreamEventType.RUN_STATUS, runId, status: AgentExecutionStatus.FAILED });
  }
  emit({ type: AgentStreamEventType.DONE });
  return {
    type: TelemetryEventType.RUN_RECORDED,
    runId,
    appId: params.appId,
    profileId: params.profileId,
    profileVersion: params.profileVersion,
    userId: params.userId,
    status: aborted
      ? StudioRunStatus.CANCELLED
      : finalSuccess
        ? StudioRunStatus.SUCCESS
        : StudioRunStatus.FAILED,
    durationMs: usageSummary.durationMs,
    tokensIn: params.totalInputTokens,
    tokensOut: params.totalOutputTokens,
    cachedTokens: usageSummary.cachedTokens,
    ttftMs: usageSummary.ttftMs,
    reasoningTokens: params.totalReasoningTokens,
    totalCostUsd: usageSummary.costUsd,
    errorCode: finalSuccess ? undefined : lastError.slice(0, GATEWAY_LIMITS.ERROR_CODE_MAX_CHARS),
  };
}
