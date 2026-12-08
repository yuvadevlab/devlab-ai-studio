/**
 * @file apps/gateway/src/modules/gateway/gateway-usage.helper.ts
 * @description Builds normalized `AgentStreamEventType.USAGE` frames and cost summaries for gateway runs.
 */

import { CATALOG_BOUNDS } from "@devlab-ai-studio/shared-types";
import type { ResolvedModelTarget } from "@devlab-ai-studio/validation";
import { AgentStreamEventType, type AgentStreamEvent } from "@yuva-devlab/agent-protocol";

const TOKENS_PER_MILLION = 1_000_000;

/** Computes cumulative token cost, duration, and the corresponding `USAGE` SSE event. */
export function buildGatewayUsageEvent(params: {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCachedTokens: number;
  totalReasoningTokens: number;
  usedTarget: ResolvedModelTarget;
  startedAt: number;
  firstTtftMs?: number;
  totalToolCalls: number;
}): { event: AgentStreamEvent; costUsd: number; durationMs: number } {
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
  const costUsd =
    (totalInputTokens / TOKENS_PER_MILLION) * effectiveInputRate +
    (totalOutputTokens / TOKENS_PER_MILLION) * effectiveOutputRate;

  return {
    costUsd,
    durationMs,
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
