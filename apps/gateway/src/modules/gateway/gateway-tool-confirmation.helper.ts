/**
 * @file apps/gateway/src/modules/gateway/gateway-tool-confirmation.helper.ts
 * @description HITL confirmation pausing, parameter editing, and resume execution helper.
 */

import {
  AgentCardType,
  AgentExecutionStatus,
  AgentRiskLevel,
  AgentStreamEventType,
  type AgentCard,
  type AgentEditableParam,
  type AgentStreamEvent,
} from "@yuva-devlab/agent-protocol";
import { MCP_CONFIRMED_ACTION_ARG } from "../../config/gateway.constants";
import type { StreamedToolCall } from "./llm-tool-stream.executor";
import type { McpClientService, McpRequestContext } from "./mcp-client.service";
import type { RunEventStoreService } from "./run-event-store.service";

export async function executeToolConfirmationFlow(params: {
  runId: string;
  tc: StreamedToolCall;
  structured: Record<string, unknown>;
  mcpEndpointUrl?: string | null;
  mcpContext: McpRequestContext;
  toolStartedAt: number;
  mcpClient: McpClientService;
  runStore: RunEventStoreService;
  emit: (event: AgentStreamEvent) => void;
}): Promise<Record<string, unknown>> {
  const {
    runId,
    tc,
    structured,
    mcpEndpointUrl,
    mcpContext,
    toolStartedAt,
    mcpClient,
    runStore,
    emit,
  } = params;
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
          title: typeof structured.summary === "string" ? structured.summary : `Confirm ${tc.name}`,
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

  const decision = await runStore.awaitActionDecision(runId, actionId, version, tc.name);
  emit({
    type: AgentStreamEventType.RUN_STATUS,
    runId,
    status: AgentExecutionStatus.RUNNING,
    timestamp: new Date().toISOString(),
  });

  if (decision.approved && mcpEndpointUrl) {
    const confirmedArgs = {
      ...(decision.editedParams ?? tc.arguments),
      [MCP_CONFIRMED_ACTION_ARG]: actionId,
    };
    const confirmedResult = await mcpClient.callTool(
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
