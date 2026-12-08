"use client";

import { Activity, CircleDollarSign, Clock3, StudioKpiCard } from "@devlab-ai-studio/ui";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import type { TelemetrySummary } from "./telemetry.helpers";

/** Renders spend, cache, latency, and error-rate metrics for the loaded run window. */
export function TelemetrySummaryCards({ summary }: { summary: TelemetrySummary }) {
  const copy = STUDIO_WEB_COPY.TELEMETRY;
  const missingValue = copy.NO_VALUE;
  const averageTtft =
    summary.averageTtftMs === null ? missingValue : Math.round(summary.averageTtftMs);
  const averageLatency =
    summary.averageLatencyMs > 0 ? Math.round(summary.averageLatencyMs) : missingValue;
  const errorRate =
    summary.errorRatePercent === null ? missingValue : `${summary.errorRatePercent.toFixed(1)}%`;

  return (
    <div className="studio-kpi-grid">
      <StudioKpiCard
        label={copy.TOTAL_SPEND}
        windowLabel={copy.SUMMARY_WINDOW}
        value={`$${summary.totalSpendUsd.toFixed(2)}`}
        icon={<CircleDollarSign size={14} />}
      />
      <StudioKpiCard
        label={copy.CACHE_HIT}
        windowLabel={copy.SUMMARY_WINDOW}
        value={`${summary.cacheHitPercent.toFixed(1)}%`}
        icon={<Activity size={14} />}
      />
      <StudioKpiCard
        label={copy.AVG_TTFT}
        windowLabel={copy.SUMMARY_WINDOW}
        value={averageTtft}
        unit={summary.averageTtftMs === null ? undefined : copy.MS}
        footer={
          <span>
            {copy.AVG_LATENCY}: {averageLatency}
            {summary.averageLatencyMs > 0 ? ` ${copy.MS}` : ""}
          </span>
        }
        icon={<Clock3 size={14} />}
      />
      <StudioKpiCard
        label={copy.ERROR_RATE}
        windowLabel={copy.SUMMARY_WINDOW}
        value={errorRate}
        icon={<Activity size={14} />}
      />
    </div>
  );
}
