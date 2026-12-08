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
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { SSE_HTTP_STATUS_OK, StudioApiRoute } from "@devlab-ai-studio/shared-types";
import { gatewayRunRequestSchema } from "@devlab-ai-studio/validation";
import {
  AgentExecutionStatus,
  AgentStreamEventType,
  formatSseFrame,
  type AgentStreamEvent,
} from "@yuva-devlab/agent-protocol";
import {
  GatewayAuthGuard,
  type GatewayAuthenticatedRequest,
} from "../../common/auth/gateway-auth.guard";
import {
  assertGatewayAppAccess,
  assertGatewayRunAccess,
  buildSseHeaders,
  extractSafeMcpContext,
  type FastifyRawReply,
} from "./gateway-auth.helpers";
import { GatewayService } from "./gateway.service";
import { RunEventStoreService } from "./run-event-store.service";

@Controller(StudioApiRoute.GATEWAY)
@UseGuards(GatewayAuthGuard)
export class GatewayController {
  constructor(
    private readonly gatewayService: GatewayService,
    private readonly runStore: RunEventStoreService,
  ) {}

  @Post(StudioApiRoute.GATEWAY_RUNS_STREAM)
  async streamRun(
    @Req() req: GatewayAuthenticatedRequest,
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
    assertGatewayAppAccess(req, appSlug);
    const mcpContext = extractSafeMcpContext(headers, parsed.data.conversationId);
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
  startRun(
    @Req() req: GatewayAuthenticatedRequest,
    @Body() body: unknown,
    @Headers() headers: Record<string, string | undefined>,
  ) {
    const parsed = gatewayRunRequestSchema.safeParse(body);
    if (!parsed.success || !parsed.data.appSlug) {
      throw new BadRequestException(
        parsed.success ? "appSlug is required" : parsed.error.flatten(),
      );
    }

    const appSlug = parsed.data.appSlug;
    assertGatewayAppAccess(req, appSlug);

    return this.gatewayService.startBackgroundRun(
      { ...parsed.data, appSlug },
      extractSafeMcpContext(headers, parsed.data.conversationId),
    );
  }

  @Get(StudioApiRoute.GATEWAY_RUN_EVENTS)
  replayAndTailEvents(
    @Req() req: GatewayAuthenticatedRequest,
    @Param("runId") runId: string,
    @Query("afterSeq") afterSeqRaw: string | undefined,
    @Headers() headers: Record<string, string | undefined>,
    @Res() reply: FastifyRawReply,
  ): void {
    const run = assertGatewayRunAccess(req, this.runStore.getRun(runId), runId);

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
  pauseRun(@Req() req: GatewayAuthenticatedRequest, @Param("runId") runId: string) {
    assertGatewayRunAccess(req, this.runStore.getRun(runId), runId);
    if (!this.runStore.pauseRun(runId)) {
      throw new NotFoundException(`Active run "${runId}" not found`);
    }
    return { ok: true, runId, status: AgentExecutionStatus.PENDING };
  }

  @Post(StudioApiRoute.GATEWAY_RUN_RESUME)
  resumeRun(@Req() req: GatewayAuthenticatedRequest, @Param("runId") runId: string) {
    assertGatewayRunAccess(req, this.runStore.getRun(runId), runId);
    if (!this.runStore.resumeRun(runId)) {
      throw new NotFoundException(`Active run "${runId}" not found`);
    }
    return { ok: true, runId, status: AgentExecutionStatus.RUNNING };
  }

  @Post(StudioApiRoute.GATEWAY_RUN_CANCEL)
  cancelRun(@Req() req: GatewayAuthenticatedRequest, @Param("runId") runId: string) {
    assertGatewayRunAccess(req, this.runStore.getRun(runId), runId);
    if (!this.runStore.cancelRun(runId)) {
      throw new NotFoundException(`Run "${runId}" not found`);
    }
    return { ok: true, runId, status: AgentExecutionStatus.CANCELLED };
  }

  @Post(StudioApiRoute.GATEWAY_RUN_REDIRECT)
  redirectRun(
    @Req() req: GatewayAuthenticatedRequest,
    @Param("runId") runId: string,
    @Body() body: { instruction?: string },
  ) {
    assertGatewayRunAccess(req, this.runStore.getRun(runId), runId);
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
    @Req() req: GatewayAuthenticatedRequest,
    @Param("runId") runId: string,
    @Param("actionId") actionId: string,
    @Body() body: { version?: number; editedParams?: Record<string, unknown> },
  ) {
    assertGatewayRunAccess(req, this.runStore.getRun(runId), runId);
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
    @Req() req: GatewayAuthenticatedRequest,
    @Param("runId") runId: string,
    @Param("actionId") actionId: string,
    @Body() body: { version?: number; reason?: string },
  ) {
    assertGatewayRunAccess(req, this.runStore.getRun(runId), runId);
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
}
