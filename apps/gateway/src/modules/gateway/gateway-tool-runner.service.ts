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
import type { GatewayChatMessage, StreamedToolCall } from "./llm-tool-stream.executor";
import {
  McpClientService,
  type McpRequestContext,
  type McpToolDefinition,
} from "./mcp-client.service";
import { RunEventStoreService } from "./run-event-store.service";
import { SessionToolReadCache } from "./session-tool-cache.helper";
import { executeToolConfirmationFlow } from "./gateway-tool-confirmation.helper";

export type GatewayEventSink = (event: AgentStreamEvent) => void;

@Injectable()
export class GatewayToolRunnerService {
  private readonly logger = new Logger(GatewayToolRunnerService.name);
  private readonly readCache = new SessionToolReadCache();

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
        const isCacheable = this.readCache.isReadCacheable(tc.name, toolMeta);
        const cachedResult =
          mcpEndpointUrl && isCacheable
            ? this.readCache.get(
                tc.name,
                tc.arguments,
                mcpContext.conversationId,
                mcpContext.workspaceId,
              )
            : undefined;
        const mcpResult = cachedResult
          ? cachedResult
          : mcpEndpointUrl
            ? await this.mcpClient.callTool(mcpEndpointUrl, tc.name, tc.arguments, mcpContext)
            : { isError: true, content: [{ type: "text", text: "No MCP endpoint configured" }] };

        if (!isCacheable) {
          this.readCache.invalidateScope(mcpContext.conversationId, mcpContext.workspaceId);
        } else if (!cachedResult && mcpEndpointUrl) {
          this.readCache.set(
            tc.name,
            tc.arguments,
            mcpResult,
            mcpContext.conversationId,
            mcpContext.workspaceId,
          );
        }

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
    return executeToolConfirmationFlow({
      ...params,
      mcpClient: this.mcpClient,
      runStore: this.runStore,
    });
  }
}
