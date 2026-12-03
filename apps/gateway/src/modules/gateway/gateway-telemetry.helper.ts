/**
 * @file apps/gateway/src/modules/gateway/gateway-telemetry.helper.ts
 * @description Pure builders for Gateway telemetry events (runs, LLM attempts, tool calls) and tool UI events.
 */

import {
  CATALOG_BOUNDS,
  StudioAttemptStatus,
  StudioRunStatus,
  TelemetryEventType,
} from "@devlab-ai-studio/shared-types";
import type { ResolvedModelTarget, TelemetryEvent } from "@devlab-ai-studio/validation";
import {
  AgentCardType,
  AgentExecutionStatus,
  AgentRiskLevel,
  AgentStreamEventType,
  type AgentCard,
  type AgentEditableParam,
  type AgentStreamEvent,
} from "@yuva-devlab/agent-protocol";

const TOKENS_PER_MILLION = 1_000_000;

/** Computes USD cost for an LLM attempt or run using platform minimum cost bounds. */
export function computeTargetCostUsd(
  target: Pick<ResolvedModelTarget, "inputCostPer1M" | "outputCostPer1M">,
  tokensIn: number,
  tokensOut: number,
): number {
  const inputRate = Math.max(target.inputCostPer1M, CATALOG_BOUNDS.MIN_PLATFORM_COST_PER_1M);
  const outputRate = Math.max(target.outputCostPer1M, CATALOG_BOUNDS.MIN_PLATFORM_COST_PER_1M);
  return (
    (tokensIn / TOKENS_PER_MILLION) * inputRate + (tokensOut / TOKENS_PER_MILLION) * outputRate
  );
}

/** Builds a `run.recorded` telemetry event for run start or completion. */
export function buildRunTelemetryEvent(params: {
  runId: string;
  appId: string;
  profileId: string;
  profileVersion: number;
  userId: string;
  status: StudioRunStatus;
  durationMs: number;
  tokensIn: number;
  tokensOut: number;
  reasoningTokens: number;
  totalCostUsd: number;
  errorCode?: string;
}): TelemetryEvent {
  return {
    type: TelemetryEventType.RUN_RECORDED,
    ...params,
  };
}

/** Builds an `attempt.recorded` telemetry event for an LLM provider/model call. */
export function buildAttemptTelemetryEvent(params: {
  runId: string;
  target: ResolvedModelTarget;
  attemptIndex: number;
  latencyMs: number;
  status: StudioAttemptStatus;
  tokensIn: number;
  tokensOut: number;
  ttftMs?: number;
  errorCode?: string;
}): TelemetryEvent {
  const { target, attemptIndex, tokensIn, tokensOut } = params;
  return {
    type: TelemetryEventType.ATTEMPT_RECORDED,
    runId: params.runId,
    providerId: target.providerId,
    modelId: target.id,
    attemptIndex,
    isFallback: attemptIndex > 0,
    ttftMs: params.ttftMs,
    latencyMs: params.latencyMs,
    status: params.status,
    tokensIn,
    tokensOut,
    costUsd: computeTargetCostUsd(target, tokensIn, tokensOut),
    errorCode: params.errorCode,
  };
}

/** Builds a `tool.recorded` telemetry event for an MCP tool execution. */
export function buildToolTelemetryEvent(params: {
  runId: string;
  toolName: string;
  durationMs: number;
  ok: boolean;
  errorCode?: string;
}): TelemetryEvent {
  return {
    type: TelemetryEventType.TOOL_RECORDED,
    ...params,
  };
}

/** Builds a normalized `CONFIRMATION_REQUIRED` SSE payload from a structured MCP result. */
export function buildConfirmationRequiredEvent(
  toolName: string,
  actionId: string,
  version: number,
  structured: Record<string, unknown>,
): AgentStreamEvent {
  const editableParams = Array.isArray(structured.editableParams)
    ? (structured.editableParams as AgentEditableParam[])
    : undefined;
  const card: AgentCard =
    structured.card && typeof structured.card === "object" && "type" in structured.card
      ? (structured.card as AgentCard)
      : {
          type: AgentCardType.CONFIRMATION,
          title:
            typeof structured.summary === "string" ? structured.summary : `Confirm ${toolName}`,
        };

  return {
    type: AgentStreamEventType.CONFIRMATION_REQUIRED,
    actionId,
    version,
    tool: toolName,
    reason: typeof structured.reason === "string" ? structured.reason : undefined,
    expectedOutcome:
      typeof structured.expectedOutcome === "string" ? structured.expectedOutcome : undefined,
    riskLevel: (structured.riskLevel as AgentRiskLevel | undefined) ?? AgentRiskLevel.MEDIUM,
    editableParams,
    card,
  };
}

/** Emits an MCP tool discovery activity event. */
export function emitDiscoveryActivity(
  emit: (event: AgentStreamEvent) => void,
  id: string,
  status: AgentExecutionStatus,
  startedAt: string,
  startedAtMs: number,
  summary?: string,
): void {
  const completed = status !== AgentExecutionStatus.RUNNING;
  emit({
    type: AgentStreamEventType.ACTIVITY,
    activity: {
      id,
      title: "Discovering workspace tools via MCP",
      status,
      startedAt,
      ...(completed
        ? {
            completedAt: new Date().toISOString(),
            durationMs: Date.now() - startedAtMs,
            summary,
          }
        : {}),
    },
  });
}
