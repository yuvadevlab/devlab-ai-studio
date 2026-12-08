import { StudioAttemptStatus, TelemetryEventType } from "@devlab-ai-studio/shared-types";
import type { ResolvedModelTarget } from "@devlab-ai-studio/validation";
import type { TelemetryEvent } from "@devlab-ai-studio/validation";
import type { GatewayChatMessage } from "./llm-tool-stream.executor";
import { executeToolAwareModelStream } from "./llm-tool-stream.executor";
import type { McpToolDefinition } from "./mcp-client.service";
import { GATEWAY_LIMITS } from "../../config/gateway.constants";

type ModelAttemptResult = Awaited<ReturnType<typeof executeToolAwareModelStream>>;

/** Attempts configured model targets in order and records their telemetry. */
export async function executeGatewayModelCandidates(params: {
  candidates: ResolvedModelTarget[];
  primaryModelId: string;
  attemptIndex: number;
  lastError: string;
  failedTargetKeys: Set<string>;
  runId: string;
  messages: GatewayChatMessage[];
  tools: McpToolDefinition[];
  temperature: number;
  maxTokens: number;
  promptCacheKey: string;
  signal: AbortSignal;
  onDelta: (content: string) => void;
  onReasoning: (content: string) => void;
  publish: (event: TelemetryEvent) => void;
  onFailure: (target: ResolvedModelTarget, message: string) => void;
}): Promise<{
  turnResult?: ModelAttemptResult;
  usedTarget?: ResolvedModelTarget;
  attemptIndex: number;
  lastError: string;
}> {
  let attemptIndex = params.attemptIndex;
  let lastError = params.lastError;
  let turnResult: ModelAttemptResult | undefined;
  let usedTarget: ResolvedModelTarget | undefined;

  for (const target of params.candidates) {
    const turnAttemptStart = Date.now();
    const isFallback = target.modelId !== params.primaryModelId;
    try {
      turnResult = await executeToolAwareModelStream(
        target,
        {
          messages: params.messages,
          tools: params.tools,
          temperature: params.temperature,
          maxTokens: params.maxTokens,
          promptCacheKey: params.promptCacheKey,
        },
        {
          signal: params.signal,
          onDelta: params.onDelta,
          onReasoning: params.onReasoning,
        },
      );
      usedTarget = target;
      params.publish({
        type: TelemetryEventType.ATTEMPT_RECORDED,
        runId: params.runId,
        providerId: target.providerId,
        modelId: target.id,
        attemptIndex: attemptIndex++,
        isFallback,
        ttftMs: turnResult.ttftMs,
        latencyMs: Date.now() - turnAttemptStart,
        status: StudioAttemptStatus.SUCCESS,
        tokensIn: turnResult.inputTokens,
        tokensOut: turnResult.outputTokens,
        costUsd: 0,
      });
      break;
    } catch (error) {
      lastError = (error as Error).message;
      params.failedTargetKeys.add(`${target.provider}:${target.modelId}`);
      params.publish({
        type: TelemetryEventType.ATTEMPT_RECORDED,
        runId: params.runId,
        providerId: target.providerId,
        modelId: target.id,
        attemptIndex: attemptIndex++,
        isFallback,
        latencyMs: Date.now() - turnAttemptStart,
        status: StudioAttemptStatus.ERROR,
        errorCode: lastError.slice(0, GATEWAY_LIMITS.ERROR_CODE_MAX_CHARS),
        tokensIn: 0,
        tokensOut: 0,
        costUsd: 0,
      });
      params.onFailure(target, lastError);
      if (params.signal.aborted) break;
    }
  }

  return { turnResult, usedTarget, attemptIndex, lastError };
}
