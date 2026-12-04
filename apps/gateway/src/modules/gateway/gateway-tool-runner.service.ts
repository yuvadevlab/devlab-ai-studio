/**
 * @file apps/gateway/src/modules/gateway/gateway-tool-runner.service.ts
 * @description Executes MCP tool calls emitted by the LLM, including HITL confirmation
 * pausing, parameter editing, and tool result emission.
 */

import { Injectable } from "@nestjs/common";
import {
  AgentCardType,
  AgentExecutionStatus,
  AgentRiskLevel,
  AgentStreamEventType,
  AgentToolCategory,
  type AgentCard,
  type AgentEditableParam,
  type AgentStreamEvent,
} from "@yuva-devlab/agent-protocol";
import { Logger } from "@yuva-devlab/logger";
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
    emit({
      type: AgentStreamEventType.ACTIVITY,
      activity: {
        id: activityId,
        title: "Discovering workspace tools via MCP",
        status: AgentExecutionStatus.RUNNING,
        startedAt,
      },
    });
    try {
      const tools = await this.mcpClient.listTools(mcpEndpointUrl, mcpContext);
      emit({
        type: AgentStreamEventType.ACTIVITY,
        activity: {
          id: activityId,
          title: "Discovering workspace tools via MCP",
          status: AgentExecutionStatus.COMPLETED,
          startedAt,
          completedAt: new Date().toISOString(),
          durationMs: Date.now() - startedAtMs,
          summary: `${tools.length} tools available`,
        },
      });
      return tools;
    } catch (error) {
      this.logger.warn(`[discoverTools] MCP discovery failed: ${(error as Error).message}`);
      emit({
        type: AgentStreamEventType.ACTIVITY,
        activity: {
          id: activityId,
          title: "Discovering workspace tools via MCP",
          status: AgentExecutionStatus.FAILED,
          startedAt,
          completedAt: new Date().toISOString(),
          durationMs: Date.now() - startedAtMs,
          summary: (error as Error).message,
        },
      });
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
        emit({
          type: AgentStreamEventType.TOOL_RESULT,
          callId: tc.id,
          tool: tc.name,
          ok: !mcpResult.isError,
          result: JSON.stringify(resultPayload),
          durationMs: Date.now() - toolStartedAt,
          completedAt: new Date().toISOString(),
        });
        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(resultPayload),
        });
      } catch (err) {
        const errMsg = (err as Error).message;
        emit({
          type: AgentStreamEventType.TOOL_RESULT,
          callId: tc.id,
          tool: tc.name,
          ok: false,
          error: errMsg,
          durationMs: Date.now() - toolStartedAt,
          completedAt: new Date().toISOString(),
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
    const editableParams = Array.isArray(structured.editableParams)
      ? (structured.editableParams as AgentEditableParam[])
      : undefined;

    const card: AgentCard =
      structured.card && typeof structured.card === "object" && "type" in structured.card
        ? (structured.card as AgentCard)
        : {
            type: AgentCardType.CONFIRMATION,
            title:
              typeof structured.summary === "string" ? structured.summary : `Confirm ${tc.name}`,
          };

    emit({
      type: AgentStreamEventType.RUN_STATUS,
      runId,
      status: AgentExecutionStatus.WAITING_APPROVAL,
      timestamp: new Date().toISOString(),
    });
    emit({
      type: AgentStreamEventType.CONFIRMATION_REQUIRED,
      actionId,
      version,
      tool: tc.name,
      reason: typeof structured.reason === "string" ? structured.reason : undefined,
      expectedOutcome:
        typeof structured.expectedOutcome === "string" ? structured.expectedOutcome : undefined,
      riskLevel: (structured.riskLevel as AgentRiskLevel | undefined) ?? AgentRiskLevel.MEDIUM,
      editableParams,
      card,
    });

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
      emit({
        type: AgentStreamEventType.TOOL_RESULT,
        callId: tc.id,
        tool: tc.name,
        ok: !confirmedResult.isError,
        result: JSON.stringify(resultPayload),
        durationMs: Date.now() - toolStartedAt,
        completedAt: new Date().toISOString(),
      });
      return resultPayload;
    }

    const rejectedPayload = {
      rejected: true,
      reason: decision.reason ?? "User rejected the action",
    };
    emit({
      type: AgentStreamEventType.TOOL_RESULT,
      callId: tc.id,
      tool: tc.name,
      ok: false,
      error: rejectedPayload.reason,
      result: JSON.stringify(rejectedPayload),
      durationMs: Date.now() - toolStartedAt,
      completedAt: new Date().toISOString(),
    });
    return rejectedPayload;
  }
}
