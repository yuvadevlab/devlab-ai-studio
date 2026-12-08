/**
 * @file apps/web/src/features/overview/overview.helpers.ts
 * @description Status tone and model label helpers for OverviewFeature.
 */

import { StudioRunStatus } from "@devlab-ai-studio/shared-types";
import { StudioStatusTone } from "@devlab-ai-studio/ui";
import type { StudioAgentRun } from "@/lib/studio-api";

export const OVERVIEW_TOP_MODELS_LIMIT = 5;
export const OVERVIEW_RECENT_RUNS_LIMIT = 10;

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
