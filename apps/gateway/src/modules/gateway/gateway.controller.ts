/**
 * @file apps/gateway/src/modules/gateway/gateway.controller.ts
 * @description Fastify SSE and run-control endpoints for Studio Gateway:
 * streaming runs, background run creation, `afterSeq` reconnection, pause/resume/cancel/redirect,
 * and HITL action confirmation/rejection.
 */

import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
} from "@nestjs/common";
import {
  HttpHeader,
  HttpHeaderValue,
  SSE_HTTP_STATUS_OK,
  StudioApiRoute,
} from "@devlab-ai-studio/shared-types";
import { gatewayRunRequestSchema } from "@devlab-ai-studio/validation";
import {
  AgentExecutionStatus,
  AgentStreamEventType,
  formatSseFrame,
  type AgentStreamEvent,
} from "@yuva-devlab/agent-protocol";
import { loadGatewayConfig } from "../../config/gateway-config";
import { GatewayService } from "./gateway.service";
import type { McpRequestContext } from "./mcp-client.service";
import { RunEventStoreService } from "./run-event-store.service";

interface FastifyRawReply {
  getHeaders?: () => Record<string, string | string[] | number | undefined>;
  raw: {
    writeHead: (statusCode: number, headers: Record<string, string>) => void;
    write: (chunk: string) => boolean;
    end: () => void;
    on: (event: string, listener: () => void) => void;
  };
}

function buildSseHeaders(reply: FastifyRawReply, requestOrigin?: string): Record<string, string> {
  const merged: Record<string, string> = {};
  const existing = reply.getHeaders?.() ?? {};
  for (const [key, value] of Object.entries(existing)) {
    if (value === undefined) continue;
    merged[key.toLowerCase()] = Array.isArray(value) ? value.join(", ") : String(value);
  }

  // Ensure CORS headers survive raw.writeHead() even if Fastify's onSend hook hasn't run.
  if (!merged["access-control-allow-origin"] && requestOrigin) {
    const { corsOrigins } = loadGatewayConfig();
    if (corsOrigins.includes(requestOrigin)) {
      merged["access-control-allow-origin"] = requestOrigin;
      merged["access-control-allow-credentials"] = "true";
      merged["vary"] = "Origin";
    }
  }

  return {
    ...merged,
    [HttpHeader.CONTENT_TYPE]: HttpHeaderValue.SSE_CONTENT_TYPE,
    [HttpHeader.CACHE_CONTROL]: HttpHeaderValue.SSE_CACHE_CONTROL,
    [HttpHeader.CONNECTION]: HttpHeaderValue.KEEP_ALIVE,
    [HttpHeader.ACCEL_BUFFERING]: HttpHeaderValue.NO,
  };
}

@Controller(StudioApiRoute.GATEWAY)
export class GatewayController {
  constructor(
    private readonly gatewayService: GatewayService,
    private readonly runStore: RunEventStoreService,
  ) {}

  @Post(StudioApiRoute.GATEWAY_RUNS_STREAM)
  async streamRun(
    @Body() body: unknown,
    @Headers() headers: Record<string, string | undefined>,
    @Res() reply: FastifyRawReply,
  ): Promise<void> {
    const parsed = gatewayRunRequestSchema.safeParse(body);
    if (!parsed.success || !parsed.data.appSlug) {
      throw new BadRequestException(
        parsed.success ? "appSlug is required" : parsed.error.flatten(),
      );
    }

    const appSlug = parsed.data.appSlug;
    this.gatewayService.verifyAppKey(
      appSlug,
      headers[HttpHeader.AUTHORIZATION.toLowerCase()] ?? headers[HttpHeader.AUTHORIZATION],
    );

    const mcpContext = this.extractMcpContext(headers);
    reply.raw.writeHead(SSE_HTTP_STATUS_OK, buildSseHeaders(reply, headers.origin));

    const writeEvent = (event: AgentStreamEvent) => {
      reply.raw.write(formatSseFrame(event));
    };

    try {
      await this.gatewayService.streamRun({ ...parsed.data, appSlug }, mcpContext, writeEvent);
    } finally {
      reply.raw.end();
    }
  }

  @Post(StudioApiRoute.GATEWAY_RUNS)
  startRun(@Body() body: unknown, @Headers() headers: Record<string, string | undefined>) {
    const parsed = gatewayRunRequestSchema.safeParse(body);
    if (!parsed.success || !parsed.data.appSlug) {
      throw new BadRequestException(
        parsed.success ? "appSlug is required" : parsed.error.flatten(),
      );
    }

    const appSlug = parsed.data.appSlug;
    this.gatewayService.verifyAppKey(
      appSlug,
      headers[HttpHeader.AUTHORIZATION.toLowerCase()] ?? headers[HttpHeader.AUTHORIZATION],
    );

    return this.gatewayService.startBackgroundRun(
      { ...parsed.data, appSlug },
      this.extractMcpContext(headers),
    );
  }

  @Get(StudioApiRoute.GATEWAY_RUN_EVENTS)
  replayAndTailEvents(
    @Param("runId") runId: string,
    @Query("afterSeq") afterSeqRaw: string | undefined,
    @Headers() headers: Record<string, string | undefined>,
    @Res() reply: FastifyRawReply,
  ): void {
    const run = this.runStore.getRun(runId);
    if (!run) {
      throw new NotFoundException(`Run "${runId}" not found`);
    }

    const afterSeq = afterSeqRaw ? Number.parseInt(afterSeqRaw, 10) || 0 : 0;
    reply.raw.writeHead(SSE_HTTP_STATUS_OK, buildSseHeaders(reply, headers.origin));

    const missed = this.runStore.getEventsAfter(runId, afterSeq);
    let alreadyDone = false;
    for (const ev of missed) {
      reply.raw.write(formatSseFrame(ev));
      if (ev.type === AgentStreamEventType.DONE) alreadyDone = true;
    }

    if (
      alreadyDone ||
      run.status === AgentExecutionStatus.COMPLETED ||
      run.status === AgentExecutionStatus.FAILED ||
      run.status === AgentExecutionStatus.CANCELLED
    ) {
      reply.raw.end();
      return;
    }

    const unsubscribe = this.runStore.subscribe(runId, (ev) => {
      reply.raw.write(formatSseFrame(ev));
      if (ev.type === AgentStreamEventType.DONE) {
        unsubscribe();
        reply.raw.end();
      }
    });

    reply.raw.on("close", () => {
      unsubscribe();
    });
  }

  @Post(StudioApiRoute.GATEWAY_RUN_PAUSE)
  pauseRun(@Param("runId") runId: string) {
    if (!this.runStore.pauseRun(runId)) {
      throw new NotFoundException(`Active run "${runId}" not found`);
    }
    return { ok: true, runId, status: AgentExecutionStatus.PENDING };
  }

  @Post(StudioApiRoute.GATEWAY_RUN_RESUME)
  resumeRun(@Param("runId") runId: string) {
    if (!this.runStore.resumeRun(runId)) {
      throw new NotFoundException(`Active run "${runId}" not found`);
    }
    return { ok: true, runId, status: AgentExecutionStatus.RUNNING };
  }

  @Post(StudioApiRoute.GATEWAY_RUN_CANCEL)
  cancelRun(@Param("runId") runId: string) {
    if (!this.runStore.cancelRun(runId)) {
      throw new NotFoundException(`Run "${runId}" not found`);
    }
    return { ok: true, runId, status: AgentExecutionStatus.CANCELLED };
  }

  @Post(StudioApiRoute.GATEWAY_RUN_REDIRECT)
  redirectRun(@Param("runId") runId: string, @Body() body: { instruction?: string }) {
    const instruction = body?.instruction?.trim();
    if (!instruction) {
      throw new BadRequestException("instruction is required");
    }
    if (!this.runStore.redirectRun(runId, instruction)) {
      throw new NotFoundException(`Active run "${runId}" not found`);
    }
    return { ok: true, runId };
  }

  @Post(StudioApiRoute.GATEWAY_RUN_ACTION_CONFIRM)
  confirmAction(
    @Param("runId") runId: string,
    @Param("actionId") actionId: string,
    @Body() body: { version?: number; editedParams?: Record<string, unknown> },
  ) {
    const result = this.runStore.resolveAction(
      runId,
      actionId,
      { approved: true, editedParams: body?.editedParams },
      body?.version,
    );
    if (!result.ok) {
      throw new BadRequestException(result.error);
    }
    return { ok: true, runId, actionId, approved: true };
  }

  @Post(StudioApiRoute.GATEWAY_RUN_ACTION_REJECT)
  rejectAction(
    @Param("runId") runId: string,
    @Param("actionId") actionId: string,
    @Body() body: { version?: number; reason?: string },
  ) {
    const result = this.runStore.resolveAction(
      runId,
      actionId,
      { approved: false, reason: body?.reason },
      body?.version,
    );
    if (!result.ok) {
      throw new BadRequestException(result.error);
    }
    return { ok: true, runId, actionId, approved: false };
  }

  private extractMcpContext(headers: Record<string, string | undefined>): McpRequestContext {
    return {
      authorization:
        headers["x-user-authorization"] ??
        headers[HttpHeader.AUTHORIZATION.toLowerCase()] ??
        headers[HttpHeader.AUTHORIZATION],
      workspaceId: headers[HttpHeader.WORKSPACE_ID],
      requestId: headers[HttpHeader.REQUEST_ID],
      correlationId: headers[HttpHeader.CORRELATION_ID],
    };
  }
}
