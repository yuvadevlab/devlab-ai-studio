/**
 * @file apps/gateway/src/modules/gateway/run-event-store.service.ts
 * @description In-memory run state, monotonic event log, pub/sub EventEmitter for
 * SSE reconnection (`afterSeq`), execution controls (`pause`/`resume`/`cancel`/`redirect`),
 * and HITL pending action resolution with version checks.
 */

import { EventEmitter } from "node:events";
import { Injectable } from "@nestjs/common";
import {
  AgentExecutionStatus,
  AgentRunLogLevel,
  AgentStreamEventType,
  type AgentStreamEvent,
} from "@yuva-devlab/agent-protocol";

export interface PendingActionDecision {
  approved: boolean;
  editedParams?: Record<string, unknown>;
  reason?: string;
}

interface PendingActionEntry {
  actionId: string;
  version: number;
  toolName: string;
  resolve: (decision: PendingActionDecision) => void;
}

export interface GatewayRunState {
  runId: string;
  appSlug: string;
  status: AgentExecutionStatus;
  events: AgentStreamEvent[];
  nextSeq: number;
  emitter: EventEmitter;
  abortController: AbortController;
  paused: boolean;
  pauseResolvers: Array<() => void>;
  redirectInstructions: string[];
  pendingActions: Map<string, PendingActionEntry>;
  createdAtMs: number;
  completedAtMs?: number;
}

import { StudioDomainError } from "@devlab-ai-studio/shared-types";
import { GATEWAY_EVENT_CHANNEL, GATEWAY_LIMITS } from "../../config/gateway.constants";
import {
  fetchRunSnapshot,
  mirrorPendingDecision,
  mirrorRunSnapshot,
} from "./run-redis-mirror.helper";

@Injectable()
export class RunEventStoreService {
  private readonly runs = new Map<string, GatewayRunState>();

  createRun(runId: string, appSlug: string): GatewayRunState {
    if (this.runs.size >= GATEWAY_LIMITS.MAX_STORED_RUNS) {
      const oldestKey = this.runs.keys().next().value;
      if (oldestKey) this.runs.delete(oldestKey);
    }
    const emitter = new EventEmitter();
    emitter.setMaxListeners(GATEWAY_LIMITS.RUN_EMITTER_MAX_LISTENERS);
    const state: GatewayRunState = {
      runId,
      appSlug,
      status: AgentExecutionStatus.PENDING,
      events: [],
      nextSeq: 1,
      emitter,
      abortController: new AbortController(),
      paused: false,
      pauseResolvers: [],
      redirectInstructions: [],
      pendingActions: new Map(),
      createdAtMs: Date.now(),
    };
    this.runs.set(runId, state);
    void mirrorRunSnapshot({
      runId,
      appSlug,
      status: state.status,
      events: [],
      nextSeq: 1,
      paused: false,
      createdAtMs: state.createdAtMs,
    });
    return state;
  }

  getRun(runId: string): GatewayRunState | undefined {
    return this.runs.get(runId);
  }

  appendEvent(runId: string, event: AgentStreamEvent): AgentStreamEvent {
    const run = this.runs.get(runId);
    if (!run) return event;

    const seq = run.nextSeq++;
    const sequenced = { ...event, seq } as AgentStreamEvent;
    run.events.push(sequenced);

    if (sequenced.type === AgentStreamEventType.RUN_STATUS) {
      run.status = sequenced.status;
      if (
        sequenced.status === AgentExecutionStatus.COMPLETED ||
        sequenced.status === AgentExecutionStatus.FAILED ||
        sequenced.status === AgentExecutionStatus.CANCELLED
      ) {
        run.completedAtMs = Date.now();
      }
    }

    run.emitter.emit(GATEWAY_EVENT_CHANNEL, sequenced);
    if (
      sequenced.type === AgentStreamEventType.RUN_STATUS ||
      sequenced.type === AgentStreamEventType.DONE ||
      sequenced.type === AgentStreamEventType.ERROR
    ) {
      void mirrorRunSnapshot({
        runId: run.runId,
        appSlug: run.appSlug,
        status: run.status,
        events: run.events,
        nextSeq: run.nextSeq,
        paused: run.paused,
        createdAtMs: run.createdAtMs,
        completedAtMs: run.completedAtMs,
      });
    }
    return sequenced;
  }

  getEventsAfter(runId: string, afterSeq = 0): AgentStreamEvent[] {
    const run = this.runs.get(runId);
    if (!run) return [];
    return run.events.filter((ev) => (ev.seq ?? 0) > afterSeq);
  }

  async getEventsAfterAsync(runId: string, afterSeq = 0): Promise<AgentStreamEvent[]> {
    const local = this.runs.get(runId);
    if (local) {
      return local.events.filter((ev) => (ev.seq ?? 0) > afterSeq);
    }
    const snapshot = await fetchRunSnapshot(runId);
    if (!snapshot) return [];
    return snapshot.events.filter((ev) => (ev.seq ?? 0) > afterSeq);
  }

  subscribe(runId: string, listener: (event: AgentStreamEvent) => void): () => void {
    const run = this.runs.get(runId);
    if (!run) return () => undefined;
    run.emitter.on(GATEWAY_EVENT_CHANNEL, listener);
    return () => {
      run.emitter.off(GATEWAY_EVENT_CHANNEL, listener);
    };
  }

  pauseRun(runId: string): boolean {
    const run = this.runs.get(runId);
    if (!run || run.completedAtMs) return false;
    run.paused = true;
    this.appendEvent(runId, {
      type: AgentStreamEventType.LOG,
      level: AgentRunLogLevel.SYS,
      message: "Execution paused by user",
    });
    return true;
  }

  resumeRun(runId: string): boolean {
    const run = this.runs.get(runId);
    if (!run || run.completedAtMs) return false;
    run.paused = false;
    const resolvers = run.pauseResolvers.splice(0);
    for (const resolve of resolvers) resolve();
    this.appendEvent(runId, {
      type: AgentStreamEventType.RUN_STATUS,
      runId,
      status: AgentExecutionStatus.RUNNING,
      timestamp: new Date().toISOString(),
    });
    return true;
  }

  async waitIfPaused(runId: string): Promise<void> {
    const run = this.runs.get(runId);
    if (!run || !run.paused || run.abortController.signal.aborted) return;
    await new Promise<void>((resolve) => {
      run.pauseResolvers.push(resolve);
    });
  }

  cancelRun(runId: string): boolean {
    const run = this.runs.get(runId);
    if (!run) return false;
    run.paused = false;
    run.abortController.abort();
    const resolvers = run.pauseResolvers.splice(0);
    for (const resolve of resolvers) resolve();
    for (const pending of run.pendingActions.values()) {
      pending.resolve({ approved: false, reason: "Run cancelled" });
    }
    run.pendingActions.clear();
    if (!run.completedAtMs) {
      this.appendEvent(runId, {
        type: AgentStreamEventType.RUN_STATUS,
        runId,
        status: AgentExecutionStatus.CANCELLED,
        timestamp: new Date().toISOString(),
      });
    }
    return true;
  }

  redirectRun(runId: string, instruction: string): boolean {
    const run = this.runs.get(runId);
    if (!run || run.completedAtMs) return false;
    run.redirectInstructions.push(instruction);
    this.appendEvent(runId, {
      type: AgentStreamEventType.LOG,
      level: AgentRunLogLevel.SYS,
      message: `Redirect instruction queued: ${instruction}`,
    });
    return true;
  }

  consumeRedirectInstructions(runId: string): string[] {
    const run = this.runs.get(runId);
    if (!run || run.redirectInstructions.length === 0) return [];
    return run.redirectInstructions.splice(0);
  }

  awaitActionDecision(
    runId: string,
    actionId: string,
    version: number,
    toolName: string,
  ): Promise<PendingActionDecision> {
    const run = this.runs.get(runId);
    if (!run) {
      return Promise.resolve({ approved: false, reason: StudioDomainError.RUN_NOT_FOUND });
    }
    return new Promise<PendingActionDecision>((resolve) => {
      run.pendingActions.set(actionId, { actionId, version, toolName, resolve });
    });
  }

  resolveAction(
    runId: string,
    actionId: string,
    decision: PendingActionDecision,
    expectedVersion?: number,
  ): { ok: boolean; error?: string } {
    const run = this.runs.get(runId);
    if (!run) return { ok: false, error: StudioDomainError.RUN_NOT_FOUND };
    const entry = run.pendingActions.get(actionId);
    if (!entry) return { ok: false, error: "Pending action not found or already resolved" };
    if (expectedVersion !== undefined && entry.version !== expectedVersion) {
      return {
        ok: false,
        error: `Action version mismatch: expected ${entry.version}, received ${expectedVersion}`,
      };
    }
    run.pendingActions.delete(actionId);
    void mirrorPendingDecision(runId, actionId, decision);
    entry.resolve(decision);
    return { ok: true };
  }
}
