/**
 * @file apps/gateway/src/modules/gateway/gateway-tool-runner.service.ts
 * @description Executes MCP tool calls emitted by the LLM, including HITL confirmation
 * pausing, parameter editing, and tool result emission.
 */

import { Injectable } from "@nestjs/common";
import {
  AgentExecutionStatus,
  AgentStreamEventType,
  AgentToolCategory,
  type AgentStreamEvent,
} from "@yuva-devlab/agent-protocol";
import { Logger } from "@yuva-devlab/logger";
import { TelemetryPublisherService } from "../../common/telemetry/telemetry-publisher.service";
import {
  buildConfirmationRequiredEvent,
  buildToolTelemetryEvent,
  emitDiscoveryActivity,
} from "./gateway-telemetry.helper";
import type { GatewayChatMessage, StreamedToolCall } from "./llm-tool-stream.executor";
import {
  McpClientService,
  type McpRequestContext,
  type McpToolDefinition,
} from "./mcp-client.service";
import { RunEventStoreService } from "./run-event-store.service";

export type GatewayEventSink = (event: AgentStreamEvent) => void;

@Injectable()
export class GatewayToolRunnerService {
  private readonly logger = new Logger(GatewayToolRunnerService.name);

  constructor(
    private readonly mcpClient: McpClientService,
    private readonly runStore: RunEventStoreService,
    private readonly telemetry: TelemetryPublisherService,
  ) {}

  async discoverTools(
    runId: string,
    mcpEndpointUrl: string | null | undefined,
    mcpContext: McpRequestContext,
    emit: (event: AgentStreamEvent) => void,
  ): Promise<McpToolDefinition[]> {
    if (!mcpEndpointUrl) return [];
    const activityId = `act-mcp-discover-${runId}`;
    const startedAtMs = Date.now();
    const startedAt = new Date(startedAtMs).toISOString();
    emitDiscoveryActivity(emit, activityId, AgentExecutionStatus.RUNNING, startedAt, startedAtMs);
    try {
      const tools = await this.mcpClient.listTools(mcpEndpointUrl, mcpContext);
      emitDiscoveryActivity(
        emit,
        activityId,
        AgentExecutionStatus.COMPLETED,
        startedAt,
        startedAtMs,
        `${tools.length} tools available`,
      );
      return tools;
    } catch (error) {
      this.logger.warn(`[discoverTools] MCP discovery failed: ${(error as Error).message}`);
      emitDiscoveryActivity(
        emit,
        activityId,
        AgentExecutionStatus.FAILED,
        startedAt,
        startedAtMs,
        (error as Error).message,
      );
      return [];
    }
  }

  async executeToolCalls(params: {
    runId: string;
    toolCalls: StreamedToolCall[];
    tools: McpToolDefinition[];
    mcpEndpointUrl?: string | null;
    mcpContext: McpRequestContext;
    messages: GatewayChatMessage[];
    signal?: AbortSignal;
    emit: (event: AgentStreamEvent) => void;
  }): Promise<void> {
    const { runId, toolCalls, tools, mcpEndpointUrl, mcpContext, messages, signal, emit } = params;

    for (const tc of toolCalls) {
      if (signal?.aborted) break;
      const toolMeta = tools.find((t) => t.name === tc.name);
      const category = toolMeta?.category ?? AgentToolCategory.CUSTOM;
      const toolStartedAt = Date.now();

      emit({
        type: AgentStreamEventType.TOOL_CALL,
        callId: tc.id,
        tool: tc.name,
        runId,
        args: tc.arguments,
        category,
        description: toolMeta?.description,
        startedAt: new Date(toolStartedAt).toISOString(),
      });

      try {
        const mcpResult = mcpEndpointUrl
          ? await this.mcpClient.callTool(mcpEndpointUrl, tc.name, tc.arguments, mcpContext)
          : { isError: true, content: [{ type: "text", text: "No MCP endpoint configured" }] };

        const structured = mcpResult.structuredContent;
        if (structured?.requiresConfirmation === true && typeof structured.actionId === "string") {
          const payload = await this.handleConfirmation({
            runId,
            tc,
            structured,
            mcpEndpointUrl,
            mcpContext,
            toolStartedAt,
            emit,
          });
          messages.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(payload) });
          continue;
        }

        const resultPayload = structured ?? {
          text: mcpResult.content.map((c) => c.text ?? "").join("\n"),
        };
        this.emitToolOutcome({
          runId,
          tc,
          ok: !mcpResult.isError,
          resultPayload,
          toolStartedAt,
          emit,
        });
        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(resultPayload),
        });
      } catch (err) {
        const errMsg = (err as Error).message;
        this.emitToolOutcome({
          runId,
          tc,
          ok: false,
          error: errMsg,
          errorCode: errMsg.slice(0, 64),
          toolStartedAt,
          emit,
        });
        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify({ error: errMsg }),
        });
      }
    }
  }

  private async handleConfirmation(params: {
    runId: string;
    tc: StreamedToolCall;
    structured: Record<string, unknown>;
    mcpEndpointUrl?: string | null;
    mcpContext: McpRequestContext;
    toolStartedAt: number;
    emit: (event: AgentStreamEvent) => void;
  }): Promise<Record<string, unknown>> {
    const { runId, tc, structured, mcpEndpointUrl, mcpContext, toolStartedAt, emit } = params;
    const actionId = structured.actionId as string;
    const version = typeof structured.version === "number" ? structured.version : 1;

    emit({
      type: AgentStreamEventType.RUN_STATUS,
      runId,
      status: AgentExecutionStatus.WAITING_APPROVAL,
      timestamp: new Date().toISOString(),
    });
    emit(buildConfirmationRequiredEvent(tc.name, actionId, version, structured));

    const decision = await this.runStore.awaitActionDecision(runId, actionId, version, tc.name);
    emit({
      type: AgentStreamEventType.RUN_STATUS,
      runId,
      status: AgentExecutionStatus.RUNNING,
      timestamp: new Date().toISOString(),
    });

    if (decision.approved && mcpEndpointUrl) {
      const confirmedArgs = {
        ...(decision.editedParams ?? tc.arguments),
        _confirmedActionId: actionId,
      };
      const confirmedResult = await this.mcpClient.callTool(
        mcpEndpointUrl,
        tc.name,
        confirmedArgs,
        mcpContext,
      );
      const resultPayload = confirmedResult.structuredContent ?? {
        text: confirmedResult.content.map((c) => c.text ?? "").join("\n"),
      };
      this.emitToolOutcome({
        runId,
        tc,
        ok: !confirmedResult.isError,
        resultPayload,
        toolStartedAt,
        emit,
      });
      return resultPayload;
    }

    const rejectedPayload = {
      rejected: true,
      reason: decision.reason ?? "User rejected the action",
    };
    this.emitToolOutcome({
      runId,
      tc,
      ok: false,
      resultPayload: rejectedPayload,
      error: rejectedPayload.reason,
      errorCode: "USER_REJECTED",
      toolStartedAt,
      emit,
    });
    return rejectedPayload;
  }

  private emitToolOutcome(params: {
    runId: string;
    tc: StreamedToolCall;
    ok: boolean;
    resultPayload?: Record<string, unknown>;
    error?: string;
    errorCode?: string;
    toolStartedAt: number;
    emit: (event: AgentStreamEvent) => void;
  }): void {
    const durationMs = Date.now() - params.toolStartedAt;
    params.emit({
      type: AgentStreamEventType.TOOL_RESULT,
      callId: params.tc.id,
      tool: params.tc.name,
      ok: params.ok,
      ...(params.resultPayload ? { result: JSON.stringify(params.resultPayload) } : {}),
      ...(params.error ? { error: params.error } : {}),
      durationMs,
      completedAt: new Date().toISOString(),
    });
    this.telemetry.publish(
      buildToolTelemetryEvent({
        runId: params.runId,
        toolName: params.tc.name,
        durationMs,
        ok: params.ok,
        errorCode: params.errorCode,
      }),
    );
  }
}
