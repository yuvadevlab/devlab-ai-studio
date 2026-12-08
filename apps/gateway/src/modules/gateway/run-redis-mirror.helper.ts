/**
 * @file apps/gateway/src/modules/gateway/run-redis-mirror.helper.ts
 * @description Optional Upstash Redis REST mirror for Gateway run snapshots, events, and HITL decisions.
 */

import type { AgentExecutionStatus, AgentStreamEvent } from "@yuva-devlab/agent-protocol";
import { HttpHeader, HttpHeaderValue, HttpMethod } from "@devlab-ai-studio/shared-types";
import { loadGatewayConfig } from "../../config/gateway-config";
import { GATEWAY_LIMITS } from "../../config/gateway.constants";

export interface PersistedRunSnapshot {
  runId: string;
  appSlug: string;
  status: AgentExecutionStatus;
  events: AgentStreamEvent[];
  nextSeq: number;
  paused: boolean;
  createdAtMs: number;
  completedAtMs?: number;
}

const RUN_KEY_PREFIX = "devlab:gw:run:";
const RUN_TTL_SECONDS = 3_600;
const DECISION_TTL_SECONDS = 900;

async function execUpstashCommand(command: unknown[]): Promise<unknown> {
  const { upstashRedisRestUrl, upstashRedisRestToken } = loadGatewayConfig();
  if (!upstashRedisRestUrl || !upstashRedisRestToken) return null;

  const base = upstashRedisRestUrl.endsWith("/") ? upstashRedisRestUrl : `${upstashRedisRestUrl}/`;
  const res = await fetch(base, {
    method: HttpMethod.POST,
    headers: {
      [HttpHeader.CONTENT_TYPE]: HttpHeaderValue.APPLICATION_JSON,
      [HttpHeader.AUTHORIZATION]: `${HttpHeaderValue.BEARER_PREFIX}${upstashRedisRestToken}`,
    },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(GATEWAY_LIMITS.UPSTREAM_TIMEOUT_MS),
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { result?: unknown };
  return body.result ?? null;
}

export async function mirrorRunSnapshot(snapshot: PersistedRunSnapshot): Promise<void> {
  await execUpstashCommand([
    "SETEX",
    `${RUN_KEY_PREFIX}${snapshot.runId}`,
    RUN_TTL_SECONDS,
    JSON.stringify(snapshot),
  ]).catch(() => undefined);
}

export async function fetchRunSnapshot(runId: string): Promise<PersistedRunSnapshot | null> {
  const raw = await execUpstashCommand(["GET", `${RUN_KEY_PREFIX}${runId}`]).catch(() => null);
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw) as PersistedRunSnapshot;
  } catch {
    return null;
  }
}

export async function mirrorPendingDecision(
  runId: string,
  actionId: string,
  decision: unknown,
): Promise<void> {
  await execUpstashCommand([
    "SETEX",
    `${RUN_KEY_PREFIX}${runId}:decision:${actionId}`,
    DECISION_TTL_SECONDS,
    JSON.stringify(decision),
  ]).catch(() => undefined);
}
