/**
 * @file apps/web/src/features/telemetry/telemetry.helpers.ts
 * @description Histogram binning and status formatting helpers for TelemetryFeature.
 */

import { StudioStatusTone, type StudioHistogramBucket } from "@devlab-ai-studio/ui";
import { StudioRunStatus } from "@devlab-ai-studio/shared-types";
import type { StudioAgentRun } from "@/lib/studio-api";

export const TELEMETRY_FILTER_ALL = "all";
const HISTOGRAM_STEP_MS = 1_250;
const HISTOGRAM_BUCKET_COUNT = 12;
const P50_QUANTILE = 0.5;
const P95_QUANTILE = 0.95;

/** Maps a run status string to a semantic UI tone. */
export function resolveTelemetryStatusTone(status: string): StudioStatusTone {
  const upper = status.toUpperCase();
  if (upper === StudioRunStatus.SUCCESS || upper === StudioRunStatus.RECOVERED) {
    return StudioStatusTone.SUCCESS;
  }
  if (upper === StudioRunStatus.RUNNING) {
    return StudioStatusTone.STREAMING;
  }
  return StudioStatusTone.ERROR;
}

/** Extracts latency in milliseconds from a run record. */
export function getRunLatency(run: StudioAgentRun): number {
  return run.durationMs ?? run.latencyMs ?? 0;
}

export interface TelemetrySummary {
  totalSpendUsd: number;
  cacheHitPercent: number;
  averageTtftMs: number | null;
  averageLatencyMs: number;
  errorRatePercent: number | null;
}

/** Computes request-window KPIs from the loaded telemetry runs. */
export function buildTelemetrySummary(runs: StudioAgentRun[]): TelemetrySummary {
  const totalTokensIn = runs.reduce((total, run) => total + run.tokensIn, 0);
  const cachedTokens = Math.min(
    totalTokensIn,
    runs.reduce((total, run) => total + run.cachedTokens, 0),
  );
  const ttftValues = runs
    .map(
      (run) =>
        run.ttftMs ??
        run.attempts?.find((attempt) => attempt.ttftMs !== null && attempt.ttftMs !== undefined)
          ?.ttftMs,
    )
    .filter((value): value is number => value !== null && value !== undefined);
  const completedRuns = runs.filter((run) => run.status.toUpperCase() !== StudioRunStatus.RUNNING);
  const errors = completedRuns.filter((run) => {
    const status = run.status.toUpperCase();
    return status !== StudioRunStatus.SUCCESS && status !== StudioRunStatus.RECOVERED;
  }).length;
  const latencyValues = completedRuns.map(getRunLatency).filter((value) => value > 0);

  return {
    totalSpendUsd: runs.reduce((total, run) => total + Number(run.totalCostUsd || 0), 0),
    cacheHitPercent: totalTokensIn > 0 ? (cachedTokens / totalTokensIn) * 100 : 0,
    averageTtftMs:
      ttftValues.length > 0
        ? ttftValues.reduce((total, value) => total + value, 0) / ttftValues.length
        : null,
    averageLatencyMs:
      latencyValues.length > 0
        ? latencyValues.reduce((total, value) => total + value, 0) / latencyValues.length
        : 0,
    errorRatePercent: completedRuns.length > 0 ? (errors / completedRuns.length) * 100 : null,
  };
}

/** Bins run latencies into 12 buckets (0–15,000+ ms) and computes p50/p95. */
export function buildTelemetryHistogram(runs: StudioAgentRun[]): {
  buckets: StudioHistogramBucket[];
  p50: number;
  p95: number;
} {
  const counts = new Array<number>(HISTOGRAM_BUCKET_COUNT).fill(0);
  const latencies = runs.map(getRunLatency).sort((a, b) => a - b);

  for (const ms of latencies) {
    const idx = Math.min(HISTOGRAM_BUCKET_COUNT - 1, Math.floor(ms / HISTOGRAM_STEP_MS));
    counts[idx] = (counts[idx] ?? 0) + 1;
  }

  const maxCount = Math.max(1, ...counts);
  const buckets = counts.map((count, index) => ({
    label: String(index * HISTOGRAM_STEP_MS),
    count,
    heightPercent: (count / maxCount) * 100,
  }));

  const p50 =
    latencies.length > 0 ? (latencies[Math.floor(latencies.length * P50_QUANTILE)] ?? 0) : 0;
  const p95 =
    latencies.length > 0 ? (latencies[Math.floor(latencies.length * P95_QUANTILE)] ?? 0) : 0;

  return { buckets, p50, p95 };
}
