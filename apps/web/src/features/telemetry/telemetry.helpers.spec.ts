import { describe, expect, it } from "vitest";
import { StudioAttemptStatus, StudioRunStatus } from "@devlab-ai-studio/shared-types";
import { buildTelemetrySummary } from "./telemetry.helpers";
import type { StudioAgentRun } from "@/lib/studio-api";

function makeRun(
  overrides: Partial<StudioAgentRun> & Pick<StudioAgentRun, "id" | "status">,
): StudioAgentRun {
  return {
    durationMs: 200,
    tokensIn: 100,
    tokensOut: 25,
    cachedTokens: 20,
    totalCostUsd: 0.1,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("buildTelemetrySummary", () => {
  it("computes spend, cache hit, TTFT, latency, and terminal error rate", () => {
    const summary = buildTelemetrySummary([
      makeRun({ id: "success", status: StudioRunStatus.SUCCESS, ttftMs: 40 }),
      makeRun({
        id: "failed",
        status: StudioRunStatus.FAILED,
        tokensIn: 300,
        cachedTokens: 60,
        totalCostUsd: 0.3,
        durationMs: 400,
        attempts: [
          {
            id: "attempt",
            attemptIndex: 0,
            isFallback: false,
            latencyMs: 400,
            ttftMs: 80,
            status: StudioAttemptStatus.ERROR,
            tokensIn: 300,
            tokensOut: 25,
            costUsd: 0.3,
          },
        ],
      }),
      makeRun({ id: "running", status: StudioRunStatus.RUNNING, durationMs: 10 }),
    ]);

    expect(summary.totalSpendUsd).toBeCloseTo(0.5);
    expect(summary.cacheHitPercent).toBe(20);
    expect(summary.averageTtftMs).toBe(60);
    expect(summary.averageLatencyMs).toBe(300);
    expect(summary.errorRatePercent).toBe(50);
  });

  it("returns no-data markers for an empty window", () => {
    expect(buildTelemetrySummary([])).toEqual({
      totalSpendUsd: 0,
      cacheHitPercent: 0,
      averageTtftMs: null,
      averageLatencyMs: 0,
      errorRatePercent: null,
    });
  });
});
