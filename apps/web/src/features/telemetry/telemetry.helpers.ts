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
