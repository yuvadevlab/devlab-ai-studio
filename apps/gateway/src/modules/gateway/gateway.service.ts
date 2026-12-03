/**
 * @file apps/gateway/src/modules/gateway/gateway.service.ts
 * @description Orchestrates multi-turn agentic execution across Studio-resolved LLM providers
 * and consumer-app MCP servers, emitting `@yuva-devlab/agent-protocol` SSE events.
 */

import crypto from "node:crypto";
import { Injectable, UnauthorizedException } from "@nestjs/common";
import {
  CRYPTO_CONSTANTS,
  FeedbackRating,
  StudioApiRoute,
  StudioRunStatus,
  buildStudioApiUrl,
} from "@devlab-ai-studio/shared-types";
import type { GatewayRunRequest, ResolvedModelTarget } from "@devlab-ai-studio/validation";
import {
  AgentExecutionStatus,
  AgentStreamEventType,
  type AgentStreamEvent,
} from "@yuva-devlab/agent-protocol";
import { Logger } from "@yuva-devlab/logger";
import { loadGatewayConfig } from "../../config/gateway-config";
import { ProfileCacheService } from "../../common/cache/profile-cache.service";
import { StudioHttpClient } from "../../common/http/studio-http.client";
import { TelemetryPublisherService } from "../../common/telemetry/telemetry-publisher.service";
import {
  appendAssistantToolCallMessage,
  buildInitialGatewayMessages,
  computeTargetCostUsd,
  emitFinalRunStreamEvents,
  executeTurnWithFallbacks,
} from "./gateway-run.helper";
import { buildRunTelemetryEvent } from "./gateway-telemetry.helper";
import { GatewayToolRunnerService, type GatewayEventSink } from "./gateway-tool-runner.service";
import type { McpRequestContext } from "./mcp-client.service";
import { RunEventStoreService } from "./run-event-store.service";

@Injectable()
export class GatewayService {
  private readonly logger = new Logger(GatewayService.name);
  private readonly config = loadGatewayConfig();

  constructor(
    private readonly profileCache: ProfileCacheService,
    private readonly telemetry: TelemetryPublisherService,
    private readonly runStore: RunEventStoreService,
    private readonly toolRunner: GatewayToolRunnerService,
    private readonly httpClient: StudioHttpClient,
  ) {}

  async submitFeedback(
    appSlug: string,
    runId: string,
    rating: FeedbackRating,
    comment?: string,
  ): Promise<unknown> {
    const url = buildStudioApiUrl(
      this.config.studioApiUrl,
      StudioApiRoute.APPS,
      appSlug,
      StudioApiRoute.ANALYTICS,
      StudioApiRoute.FEEDBACK,
    );
    return this.httpClient.postJson(url, { runId, rating, comment });
  }

  async verifyAppKey(_appSlug: string, authorizationHeader?: string): Promise<void> {
    const rawToken = authorizationHeader?.replace(/^Bearer\s+/i, "").trim();
    if (!rawToken) {
      throw new UnauthorizedException("Missing authorization token");
    }
    if (!rawToken.startsWith(CRYPTO_CONSTANTS.APP_KEY_PREFIX)) {
      return;
    }
    try {
      await this.profileCache.verifyAppKey(rawToken);
    } catch {
      throw new UnauthorizedException("Invalid or inactive consumer app key");
    }
  }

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
      const msg = (error as Error).message;
      emit({ type: AgentStreamEventType.ERROR, error: msg });
      emit({ type: AgentStreamEventType.RUN_STATUS, runId, status: AgentExecutionStatus.FAILED });
      emit({ type: AgentStreamEventType.DONE });
      return;
    }

    this.telemetry.publish(
      buildRunTelemetryEvent({
        runId,
        appId: resolved.appId,
        profileId: resolved.profileId,
        profileVersion: resolved.policy.profileVersion,
        userId: input.userId,
        status: StudioRunStatus.RUNNING,
        durationMs: 0,
        tokensIn: 0,
        tokensOut: 0,
        reasoningTokens: 0,
        totalCostUsd: 0,
      }),
    );

    const tools = await this.toolRunner.discoverTools(
      runId,
      resolved.mcpEndpointUrl,
      mcpContext,
      emit,
    );
    const messages = buildInitialGatewayMessages(
      resolved.systemPrompt,
      input.messages,
      input.prompt,
    );

    const targets: ResolvedModelTarget[] = [resolved.primaryModel, ...resolved.fallbackModels];
    const maxTurns = Math.max(1, resolved.policy.maxTurns);
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalCachedTokens = 0;
    let totalReasoningTokens = 0;
    let totalToolCalls = 0;
    let firstTtftMs: number | undefined;
    let usedTarget = resolved.primaryModel;
    let finalSuccess = false;
    let lastError = "Execution failed";

    for (let turn = 0; turn < maxTurns; turn++) {
      if (signal.aborted) break;
      await this.runStore.waitIfPaused(runId);
      if (signal.aborted) break;

      for (const instruction of this.runStore.consumeRedirectInstructions(runId)) {
        messages.push({ role: "user", content: `[User Redirect]: ${instruction}` });
      }

      const attemptOutcome = await executeTurnWithFallbacks({
        runId,
        targets,
        messages,
        tools,
        temperature: resolved.policy.temperature,
        maxTokens: resolved.policy.maxTokens,
        signal,
        emit,
        publishTelemetry: (ev) => this.telemetry.publish(ev),
        onAttemptError: (target, msg) =>
          this.logger.warn(
            `[executeRun] Target ${target.provider}/${target.modelId} failed: ${msg}`,
          ),
      });
      if (attemptOutcome.usedTarget) usedTarget = attemptOutcome.usedTarget;
      if (attemptOutcome.lastError) lastError = attemptOutcome.lastError;
      const turnResult = attemptOutcome.turnResult;
      if (!turnResult) break;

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
      appendAssistantToolCallMessage(messages, turnResult.text, turnResult.toolCalls);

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

    const totalDurationMs = Date.now() - startedAt;
    const costUsd = computeTargetCostUsd(usedTarget, totalInputTokens, totalOutputTokens);
    emitFinalRunStreamEvents({
      runId,
      finalSuccess,
      aborted: signal.aborted,
      lastError,
      usedTarget,
      totalDurationMs,
      totalInputTokens,
      totalOutputTokens,
      totalCachedTokens,
      totalReasoningTokens,
      totalToolCalls,
      firstTtftMs,
      costUsd,
      emit,
    });
    this.telemetry.publish(
      buildRunTelemetryEvent({
        runId,
        appId: resolved.appId,
        profileId: resolved.profileId,
        profileVersion: resolved.policy.profileVersion,
        userId: input.userId,
        status: signal.aborted
          ? StudioRunStatus.CANCELLED
          : finalSuccess
            ? StudioRunStatus.SUCCESS
            : StudioRunStatus.FAILED,
        durationMs: totalDurationMs,
        tokensIn: totalInputTokens,
        tokensOut: totalOutputTokens,
        reasoningTokens: totalReasoningTokens,
        totalCostUsd: costUsd,
        errorCode: finalSuccess ? undefined : lastError.slice(0, 64),
      }),
    );
  }
}
