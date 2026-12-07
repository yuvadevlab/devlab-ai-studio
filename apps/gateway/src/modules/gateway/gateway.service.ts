/**
 * @file apps/gateway/src/modules/gateway/gateway.service.ts
 * @description Orchestrates multi-turn agentic execution across Studio-resolved LLM providers
 * and consumer-app MCP servers, emitting `@yuva-devlab/agent-protocol` SSE events.
 */

import crypto from "node:crypto";
import { Injectable } from "@nestjs/common";
import {
  CATALOG_BOUNDS,
  StudioRunStatus,
  TelemetryEventType,
} from "@devlab-ai-studio/shared-types";
import type { GatewayRunRequest, ResolvedModelTarget } from "@devlab-ai-studio/validation";
import {
  AgentExecutionStatus,
  AgentStreamEventType,
  type AgentStreamEvent,
} from "@yuva-devlab/agent-protocol";
import { Logger } from "@yuva-devlab/logger";
import { ProfileCacheService } from "../../common/cache/profile-cache.service";
import { TelemetryPublisherService } from "../../common/telemetry/telemetry-publisher.service";
import { GatewayToolRunnerService, type GatewayEventSink } from "./gateway-tool-runner.service";
import { executeToolAwareModelStream, type GatewayChatMessage } from "./llm-tool-stream.executor";
import type { McpRequestContext } from "./mcp-client.service";
import { compileResponseStyleDirective } from "./response-style.helper";
import { RunEventStoreService } from "./run-event-store.service";

const TOKENS_PER_MILLION = 1_000_000;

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
      const msg = (error as Error).message;
      emit({ type: AgentStreamEventType.ERROR, error: msg });
      emit({ type: AgentStreamEventType.RUN_STATUS, runId, status: AgentExecutionStatus.FAILED });
      emit({ type: AgentStreamEventType.DONE });
      return;
    }

    const tools = await this.toolRunner.discoverTools(
      runId,
      resolved.mcpEndpointUrl,
      mcpContext,
      emit,
    );
    const messages: GatewayChatMessage[] = [];
    const styleDirective = compileResponseStyleDirective(resolved.responseStyle);
    const fullSystemPrompt = [resolved.systemPrompt, styleDirective].filter(Boolean).join("\n\n");
    if (fullSystemPrompt) messages.push({ role: "system", content: fullSystemPrompt });
    for (const m of input.messages ?? []) {
      messages.push({
        role: m.role.toLowerCase() as "system" | "user" | "assistant",
        content: m.content,
      });
    }
    if (input.prompt) messages.push({ role: "user", content: input.prompt });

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

      let turnResult: Awaited<ReturnType<typeof executeToolAwareModelStream>> | undefined;
      for (const target of targets) {
        try {
          turnResult = await executeToolAwareModelStream(
            target,
            {
              messages,
              tools,
              temperature: resolved.policy.temperature,
              maxTokens: resolved.policy.maxTokens,
            },
            {
              signal,
              onDelta: (content) => emit({ type: AgentStreamEventType.TOKEN, content }),
              onReasoning: (content) => emit({ type: AgentStreamEventType.REASONING, content }),
            },
          );
          usedTarget = target;
          break;
        } catch (err) {
          lastError = (err as Error).message;
          this.logger.warn(
            `[executeRun] Target ${target.provider}/${target.modelId} failed: ${lastError}`,
          );
          if (signal.aborted) break;
        }
      }

      if (!turnResult) {
        emit({ type: AgentStreamEventType.ERROR, error: lastError });
        emit({ type: AgentStreamEventType.RUN_STATUS, runId, status: AgentExecutionStatus.FAILED });
        emit({ type: AgentStreamEventType.DONE });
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
      messages.push({
        role: "assistant",
        content: turnResult.text,
        tool_calls: turnResult.toolCalls.map((tc) => ({
          id: tc.id,
          type: "function",
          function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
          ...(tc.extraContent ? { extra_content: tc.extraContent } : {}),
        })),
      });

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

    if (finalSuccess && !signal.aborted) {
      emit({
        type: AgentStreamEventType.USAGE,
        tokensIn: totalInputTokens,
        tokensOut: totalOutputTokens,
        cachedTokens: totalCachedTokens,
        reasoningTokens: totalReasoningTokens,
        totalTokens: totalInputTokens + totalOutputTokens,
        costUsd,
        modelId: usedTarget.modelId,
        provider: usedTarget.provider,
        latencyMs: totalDurationMs,
        ttftMs: firstTtftMs,
        contextWindow: usedTarget.contextWindow,
        contextUsedTokens: totalInputTokens,
        toolCallCount: totalToolCalls,
      });
      emit({
        type: AgentStreamEventType.RUN_STATUS,
        runId,
        status: AgentExecutionStatus.COMPLETED,
      });
    } else if (!signal.aborted) {
      emit({ type: AgentStreamEventType.ERROR, error: lastError });
      emit({ type: AgentStreamEventType.RUN_STATUS, runId, status: AgentExecutionStatus.FAILED });
    }

    emit({ type: AgentStreamEventType.DONE });
    this.telemetry.publish({
      type: TelemetryEventType.RUN_RECORDED,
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
    });
  }
}
