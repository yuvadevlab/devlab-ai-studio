"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Button,
  Download,
  EmptyState,
  LoadingState,
  Pause,
  Play,
  StudioLatencyHistogram,
  StudioPageHeader,
  StudioPanel,
  StudioSelectField,
  StudioStatusPill,
  StudioStatusTone,
  Trash2,
  toast,
} from "@devlab-ai-studio/ui";
import { StudioRunStatus } from "@devlab-ai-studio/shared-types";
import { StudioQueryKey, StudioWebDefaults } from "@/constants/routes.constants";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import { useActiveApp } from "@/lib/active-app";
import { fetchApps, fetchRecentRuns, type StudioAgentRun } from "@/lib/studio-api";
import {
  buildTelemetrySummary,
  buildTelemetryHistogram,
  getRunLatency,
  TELEMETRY_FILTER_ALL,
} from "./telemetry.helpers";
import { TelemetryRunDrawer } from "./telemetry-run-drawer";
import { TelemetryRunsTable } from "./telemetry-runs-table";
import { TelemetrySummaryCards } from "./telemetry-summary-cards";

/** Live run telemetry stream and latency distribution histogram feature. */
export function TelemetryFeature() {
  const { activeAppSlug } = useActiveApp();
  const [statusFilter, setStatusFilter] = useState(TELEMETRY_FILTER_ALL);
  const [autoScroll, setAutoScroll] = useState(true);
  const [clearedAt, setClearedAt] = useState<number>(0);
  const [selectedRun, setSelectedRun] = useState<StudioAgentRun | null>(null);

  const { data: apps = [] } = useQuery({ queryKey: [StudioQueryKey.APPS], queryFn: fetchApps });
  const targetSlug = activeAppSlug || apps[0]?.slug || "";

  const { data: runs = [], isLoading } = useQuery({
    queryKey: [StudioQueryKey.RECENT_RUNS, targetSlug],
    queryFn: () => fetchRecentRuns(targetSlug),
    enabled: Boolean(targetSlug),
    refetchInterval: autoScroll ? StudioWebDefaults.TELEMETRY_REFETCH_MS : false,
  });

  const visibleRuns = useMemo(() => {
    return runs.filter((run) => {
      if (clearedAt && new Date(run.createdAt).getTime() <= clearedAt) return false;
      if (statusFilter === TELEMETRY_FILTER_ALL) return true;
      return run.status.toUpperCase() === statusFilter.toUpperCase();
    });
  }, [runs, statusFilter, clearedAt]);

  const histogram = useMemo(() => buildTelemetryHistogram(visibleRuns), [visibleRuns]);
  const summary = useMemo(() => buildTelemetrySummary(visibleRuns), [visibleRuns]);

  const exportCsv = () => {
    const rows = [
      ["timestamp", "profile", "model", "tokens_in", "tokens_out", "latency_ms", "status", "cost"],
      ...visibleRuns.map((run) => [
        run.createdAt,
        run.profile?.slug ?? run.profileSlug ?? "",
        run.attempts?.[run.attempts.length - 1]?.model?.modelId ?? run.finalModelId ?? "",
        String(run.tokensIn),
        String(run.tokensOut),
        String(getRunLatency(run)),
        run.status,
        String(run.totalCostUsd),
      ]),
    ];
    const csv = rows
      .map((row) => row.map((field) => `"${field.replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `devlab-telemetry-${targetSlug || "studio"}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success(STUDIO_WEB_COPY.TELEMETRY.EXPORTED);
  };

  return (
    <div className="studio-page">
      <StudioPageHeader
        eyebrow={STUDIO_WEB_COPY.TELEMETRY.EYEBROW}
        title={STUDIO_WEB_COPY.TELEMETRY.TITLE}
        subtitle={STUDIO_WEB_COPY.TELEMETRY.SUBTITLE}
        action={
          <StudioStatusPill
            tone={StudioStatusTone.STREAMING}
            label={STUDIO_WEB_COPY.TELEMETRY.LIVE_BADGE}
          />
        }
      />

      {!targetSlug ? (
        <EmptyState
          title={STUDIO_WEB_COPY.COMMON.NO_DATA}
          description={STUDIO_WEB_COPY.COMMON.SELECT_APP_PROMPT}
        />
      ) : isLoading ? (
        <LoadingState message={STUDIO_WEB_COPY.COMMON.LOADING} />
      ) : (
        <>
          <TelemetrySummaryCards summary={summary} />
          <section className="studio-terminal">
            <div className="studio-telemetry-toolbar">
              <div className="studio-filter-box">
                <StudioSelectField
                  ariaLabel={STUDIO_WEB_COPY.OVERVIEW.COL_STATUS}
                  value={statusFilter}
                  onValueChange={setStatusFilter}
                  options={[
                    { value: TELEMETRY_FILTER_ALL, label: STUDIO_WEB_COPY.COMMON.ALL_STATUSES },
                    {
                      value: StudioRunStatus.SUCCESS,
                      label: STUDIO_WEB_COPY.OVERVIEW.STATUS_SUCCESS,
                    },
                    {
                      value: StudioRunStatus.RUNNING,
                      label: STUDIO_WEB_COPY.OVERVIEW.STATUS_STREAMING,
                    },
                    {
                      value: StudioRunStatus.FAILED,
                      label: STUDIO_WEB_COPY.OVERVIEW.STATUS_ERROR,
                    },
                  ]}
                />
              </div>
              <div className="studio-telemetry-actions">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setClearedAt(Date.now());
                    toast.success(STUDIO_WEB_COPY.TELEMETRY.STREAM_CLEARED);
                  }}
                >
                  <Trash2 size={13} /> {STUDIO_WEB_COPY.TELEMETRY.CLEAR}
                </Button>
                <Button variant="ghost" size="sm" onClick={exportCsv}>
                  <Download size={13} /> {STUDIO_WEB_COPY.TELEMETRY.EXPORT_CSV}
                </Button>
              </div>
            </div>

            <div className="studio-log-window" role="region" aria-live="polite">
              {visibleRuns.length === 0 ? (
                <EmptyState
                  icon={<Activity size={18} />}
                  title={STUDIO_WEB_COPY.TELEMETRY.EMPTY_TITLE}
                  description={STUDIO_WEB_COPY.TELEMETRY.EMPTY_DESC}
                />
              ) : (
                <TelemetryRunsTable runs={visibleRuns} onSelectRun={setSelectedRun} />
              )}
            </div>

            <div className="studio-telemetry-toolbar">
              <span className="studio-mono">
                {visibleRuns.length} {STUDIO_WEB_COPY.TELEMETRY.EVENTS_LABEL}
              </span>
              <Button variant="ghost" size="sm" onClick={() => setAutoScroll((prev) => !prev)}>
                {autoScroll ? <Pause size={13} /> : <Play size={13} />}{" "}
                {autoScroll
                  ? STUDIO_WEB_COPY.TELEMETRY.AUTO_SCROLL_ON
                  : STUDIO_WEB_COPY.TELEMETRY.AUTO_SCROLL_PAUSED}
              </Button>
            </div>
          </section>

          <StudioPanel
            title={STUDIO_WEB_COPY.TELEMETRY.HISTOGRAM_TITLE}
            description={STUDIO_WEB_COPY.TELEMETRY.HISTOGRAM_SUBTITLE}
            headerAction={
              <span className="studio-kpi-icon">
                <Activity size={14} />
              </span>
            }
          >
            <StudioLatencyHistogram
              ariaLabel={STUDIO_WEB_COPY.TELEMETRY.HISTOGRAM_ARIA}
              buckets={histogram.buckets}
              minLabel={STUDIO_WEB_COPY.TELEMETRY.HISTOGRAM_MIN}
              maxLabel={STUDIO_WEB_COPY.TELEMETRY.HISTOGRAM_MAX}
              p50Label={`${histogram.p50} ${STUDIO_WEB_COPY.TELEMETRY.MS}`}
              p95Label={`${histogram.p95} ${STUDIO_WEB_COPY.TELEMETRY.MS}`}
            />
          </StudioPanel>
          <TelemetryRunDrawer run={selectedRun} onClose={() => setSelectedRun(null)} />
        </>
      )}
    </div>
  );
}
