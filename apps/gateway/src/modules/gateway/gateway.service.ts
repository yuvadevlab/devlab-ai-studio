/**
 * @file apps/gateway/src/modules/gateway/gateway.service.ts
 * @description Orchestrates multi-turn agentic execution across Studio-resolved LLM providers
 * and consumer-app MCP servers, emitting `@yuva-devlab/agent-protocol` SSE events.
 */

import crypto from "node:crypto";
import { Injectable } from "@nestjs/common";
import {
  POLICY_BOUNDS,
  StudioAttemptStatus,
  StudioDomainError,
  TelemetryEventType,
} from "@devlab-ai-studio/shared-types";
import type { GatewayRunRequest, ResolvedModelTarget } from "@devlab-ai-studio/validation";
import {
  AgentExecutionStatus,
  AgentStreamEventType,
  LlmRole,
  type AgentStreamEvent,
} from "@yuva-devlab/agent-protocol";
import { Logger } from "@yuva-devlab/logger";
import { GATEWAY_LIMITS } from "../../config/gateway.constants";
import { ProfileCacheService } from "../../common/cache/profile-cache.service";
import { TelemetryPublisherService } from "../../common/telemetry/telemetry-publisher.service";
import { GatewayToolRunnerService, type GatewayEventSink } from "./gateway-tool-runner.service";
import {
  buildAssistantToolCallMessage,
  buildGatewayUsageEvent,
  buildInitialGatewayMessages,
  emitRunFailureAndDone,
  finalizeGatewayRun,
} from "./gateway-usage.helper";
import { executeToolAwareModelStream, type GatewayChatMessage } from "./llm-tool-stream.executor";
import type { McpRequestContext } from "./mcp-client.service";
import { compileResponseStyleDirective } from "./response-style.helper";
import { RunEventStoreService } from "./run-event-store.service";

@Injectable()
export class GatewayService {
  private readonly logger = new Logger(GatewayService.name);

  constructor(
    private readonly profileCache: ProfileCacheService,
    private readonly telemetry: TelemetryPublisherService,
    private readonly runStore: RunEventStoreService,
    private readonly toolRunner: GatewayToolRunnerService,
  ) {}

  startBackgroundRun(
    input: GatewayRunRequest & { appSlug: string },
    mcpContext: McpRequestContext,
  ): { runId: string; status: AgentExecutionStatus } {
    const runId = crypto.randomUUID();
    this.runStore.createRun(runId, input.appSlug);
    void this.executeRun(runId, input, mcpContext, () => undefined).catch((err: unknown) => {
      this.logger.error(`[startBackgroundRun] Unhandled run failure: ${(err as Error).message}`);
    });
    return { runId, status: AgentExecutionStatus.RUNNING };
  }

  async streamRun(
    input: GatewayRunRequest & { appSlug: string },
    mcpContext: McpRequestContext,
    emitDirect: GatewayEventSink,
  ): Promise<void> {
    const runId = crypto.randomUUID();
    this.runStore.createRun(runId, input.appSlug);
    await this.executeRun(runId, input, mcpContext, emitDirect);
  }

  private emit(runId: string, event: AgentStreamEvent, emitDirect: GatewayEventSink): void {
    emitDirect(this.runStore.appendEvent(runId, event));
  }

  private async executeRun(
    runId: string,
    input: GatewayRunRequest & { appSlug: string },
    mcpContext: McpRequestContext,
    emitDirect: GatewayEventSink,
  ): Promise<void> {
    const startedAt = Date.now();
    const signal =
      this.runStore.getRun(runId)?.abortController.signal ?? new AbortController().signal;
    const emit = (ev: AgentStreamEvent) => this.emit(runId, ev, emitDirect);

    emit({ type: AgentStreamEventType.RUN, runId });
    emit({ type: AgentStreamEventType.RUN_STATUS, runId, status: AgentExecutionStatus.RUNNING });

    let resolved: Awaited<ReturnType<ProfileCacheService["resolve"]>>;
    try {
      resolved = await this.profileCache.resolve(input.appSlug, input.profileSlug, input.overrides);
    } catch (error) {
      emitRunFailureAndDone(runId, (error as Error).message, emit);
      return;
    }

    const discoveredTools = resolved.policy.features.enableAgentMode
      ? await this.toolRunner.discoverTools(runId, resolved.mcpEndpointUrl, mcpContext, emit)
      : [];
    const allowedNamespaces = resolved.policy.enabledToolNamespaces ?? [];
    const tools =
      allowedNamespaces.length > 0
        ? discoveredTools.filter((t) => allowedNamespaces.includes(t.name.split(".")[0] ?? ""))
        : discoveredTools;
    const messages: GatewayChatMessage[] = buildInitialGatewayMessages({
      systemPrompt: resolved.systemPrompt,
      styleDirective: compileResponseStyleDirective(resolved.responseStyle),
      history: input.messages,
      prompt: input.prompt,
    });

    const targets: ResolvedModelTarget[] = [resolved.primaryModel, ...resolved.fallbackModels];
    const failedTargetKeys = new Set<string>();
    const maxTurns = Math.max(POLICY_BOUNDS.MIN_TURNS, resolved.policy.maxTurns);
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalCachedTokens = 0;
    let totalReasoningTokens = 0;
    let totalToolCalls = 0;
    let attemptIndex = 0;
    let firstTtftMs: number | undefined;
    let usedTarget = resolved.primaryModel;
    let finalSuccess = false;
    let lastError: string = StudioDomainError.EXECUTION_FAILED;

    for (let turn = 0; turn < maxTurns; turn++) {
      if (signal.aborted) break;
      await this.runStore.waitIfPaused(runId);
      if (signal.aborted) break;

      for (const instruction of this.runStore.consumeRedirectInstructions(runId)) {
        messages.push({ role: LlmRole.USER, content: `[User Redirect]: ${instruction}` });
      }

      const activeTargets = targets.filter(
        (t) => !failedTargetKeys.has(`${t.provider}:${t.modelId}`),
      );
      const candidates = activeTargets.length > 0 ? activeTargets : targets;
      let turnResult: Awaited<ReturnType<typeof executeToolAwareModelStream>> | undefined;
      for (const target of candidates) {
        const turnAttemptStart = Date.now();
        const isFallback = target.modelId !== resolved.primaryModel.modelId;
        try {
          turnResult = await executeToolAwareModelStream(
            target,
            {
              messages,
              tools,
              temperature: resolved.policy.temperature,
              maxTokens: resolved.policy.maxTokens,
              promptCacheKey: mcpContext.conversationId ?? runId,
            },
            {
              signal,
              onDelta: (content) => emit({ type: AgentStreamEventType.TOKEN, content }),
              onReasoning: (content) => emit({ type: AgentStreamEventType.REASONING, content }),
            },
          );
          usedTarget = target;
          this.telemetry.publish({
            type: TelemetryEventType.ATTEMPT_RECORDED,
            runId,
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
        } catch (err) {
          lastError = (err as Error).message;
          failedTargetKeys.add(`${target.provider}:${target.modelId}`);
          this.telemetry.publish({
            type: TelemetryEventType.ATTEMPT_RECORDED,
            runId,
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
          this.logger.warn(
            `[executeRun] Target ${target.provider}/${target.modelId} failed: ${lastError}`,
          );
          if (signal.aborted) break;
        }
      }

      if (!turnResult) {
        await this.telemetry.flush();
        emitRunFailureAndDone(runId, lastError, emit);
        return;
      }

      totalInputTokens += turnResult.inputTokens;
      totalOutputTokens += turnResult.outputTokens;
      totalCachedTokens += turnResult.cachedTokens;
      totalReasoningTokens += turnResult.reasoningTokens;
      if (firstTtftMs === undefined && turnResult.ttftMs !== undefined)
        firstTtftMs = turnResult.ttftMs;

      if (turnResult.toolCalls.length === 0) {
        finalSuccess = true;
        break;
      }

      totalToolCalls += turnResult.toolCalls.length;
      emit(
        buildGatewayUsageEvent({
          totalInputTokens,
          totalOutputTokens,
          totalCachedTokens,
          totalReasoningTokens,
          usedTarget,
          startedAt,
          firstTtftMs,
          totalToolCalls,
        }).event,
      );
      messages.push(buildAssistantToolCallMessage(turnResult.text, turnResult.toolCalls));

      await this.toolRunner.executeToolCalls({
        runId,
        toolCalls: turnResult.toolCalls,
        tools,
        mcpEndpointUrl: resolved.mcpEndpointUrl,
        mcpContext,
        messages,
        signal,
        emit,
      });
      finalSuccess = true;
    }

    const usageSummary = buildGatewayUsageEvent({
      totalInputTokens,
      totalOutputTokens,
      totalCachedTokens,
      totalReasoningTokens,
      usedTarget,
      startedAt,
      firstTtftMs,
      totalToolCalls,
    });

    this.telemetry.publish(
      finalizeGatewayRun({
        runId,
        appId: resolved.appId,
        profileId: resolved.profileId,
        profileVersion: resolved.policy.profileVersion,
        userId: input.userId ?? "",
        finalSuccess,
        aborted: signal.aborted,
        lastError,
        usageSummary,
        totalInputTokens,
        totalOutputTokens,
        totalReasoningTokens,
        emit,
      }),
    );
    await this.telemetry.flush();
  }
}
