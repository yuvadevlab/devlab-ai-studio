/**
 * @file apps/web/src/features/overview/overview.helpers.ts
 * @description Status tone and model label helpers for OverviewFeature.
 */

import { StudioRunStatus } from "@devlab-ai-studio/shared-types";
import { StudioStatusTone } from "@devlab-ai-studio/ui";
import type { StudioAgentRun } from "@/lib/studio-api";

export const OVERVIEW_TOP_MODELS_LIMIT = 5;
export const OVERVIEW_RECENT_RUNS_LIMIT = 10;
const SPARKLINE_WIDTH = 73;
const SPARKLINE_BASELINE = 22;
const SPARKLINE_HEIGHT = 20;

export function resolveRunTone(status: string): StudioStatusTone {
  const upper = status.toUpperCase();
  if (upper === StudioRunStatus.SUCCESS || upper === StudioRunStatus.RECOVERED) {
    return StudioStatusTone.SUCCESS;
  }
  if (upper === StudioRunStatus.RUNNING) {
    return StudioStatusTone.STREAMING;
  }
  return StudioStatusTone.ERROR;
}

export function resolveRunModel(run: StudioAgentRun): string {
  const lastAttempt = run.attempts?.[run.attempts.length - 1];
  return lastAttempt?.model?.modelId ?? run.finalModelId ?? "—";
}

/** Builds SVG point coordinates from recent run costs, ordered oldest to newest. */
export function buildRunCostSparklinePoints(
  runs: Array<Pick<StudioAgentRun, "totalCostUsd">>,
): string {
  const costs = runs
    .slice(0, OVERVIEW_RECENT_RUNS_LIMIT)
    .map((run) => Math.max(0, Number(run.totalCostUsd) || 0))
    .reverse();
  if (costs.length === 0) return "";

  const maxCost = Math.max(...costs);
  const scale = maxCost > 0 ? maxCost : 1;
  return costs
    .map((cost, index) => {
      const x =
        costs.length === 1
          ? SPARKLINE_WIDTH / 2
          : 1 + (index / (costs.length - 1)) * (SPARKLINE_WIDTH - 1);
      const y = SPARKLINE_BASELINE - (cost / scale) * SPARKLINE_HEIGHT;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

/** Maps an aggregate error rate to the overview's semantic status tone. */
export function resolveErrorRateTone(errorRatePercent: number | null): StudioStatusTone {
  if (errorRatePercent === null) return StudioStatusTone.WARNING;
  return errorRatePercent === 0 ? StudioStatusTone.SUCCESS : StudioStatusTone.ERROR;
}
