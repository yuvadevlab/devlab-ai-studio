"use client";

import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  StudioStatusPill,
} from "@devlab-ai-studio/ui";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import type { StudioAgentRun } from "@/lib/studio-api";
import { getRunLatency, resolveTelemetryStatusTone } from "./telemetry.helpers";

/** Lists recent runs and exposes an accessible action to inspect each run. */
export function TelemetryRunsTable({
  runs,
  onSelectRun,
}: {
  runs: StudioAgentRun[];
  onSelectRun: (run: StudioAgentRun) => void;
}) {
  const copy = STUDIO_WEB_COPY.TELEMETRY;

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{copy.DATE_TIME}</TableHead>
          <TableHead>{STUDIO_WEB_COPY.OVERVIEW.COL_PROFILE}</TableHead>
          <TableHead>{STUDIO_WEB_COPY.OVERVIEW.COL_MODEL}</TableHead>
          <TableHead>{STUDIO_WEB_COPY.OVERVIEW.COL_TOKENS}</TableHead>
          <TableHead>{STUDIO_WEB_COPY.OVERVIEW.COL_COST}</TableHead>
          <TableHead>{STUDIO_WEB_COPY.OVERVIEW.COL_LATENCY}</TableHead>
          <TableHead>{STUDIO_WEB_COPY.OVERVIEW.COL_STATUS}</TableHead>
          <TableHead>{copy.DETAILS}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {runs.map((run) => {
          const model =
            run.attempts?.[run.attempts.length - 1]?.model?.modelId ??
            run.finalModelId ??
            copy.NO_VALUE;
          return (
            <TableRow key={run.id}>
              <TableCell className="studio-muted-label" data-label={copy.DATE_TIME}>
                {new Date(run.createdAt).toLocaleString()}
              </TableCell>
              <TableCell className="studio-mono" data-label={STUDIO_WEB_COPY.OVERVIEW.COL_PROFILE}>
                {run.profile?.slug ?? run.profileSlug ?? copy.NO_VALUE}
              </TableCell>
              <TableCell className="studio-mono" data-label={STUDIO_WEB_COPY.OVERVIEW.COL_MODEL}>
                {model}
              </TableCell>
              <TableCell
                className="studio-muted-label"
                data-label={STUDIO_WEB_COPY.OVERVIEW.COL_TOKENS}
              >
                {run.tokensIn.toLocaleString()} / {run.tokensOut.toLocaleString()}
              </TableCell>
              <TableCell className="studio-mono" data-label={STUDIO_WEB_COPY.OVERVIEW.COL_COST}>
                ${Number(run.totalCostUsd ?? 0).toFixed(4)}
              </TableCell>
              <TableCell className="studio-mono" data-label={STUDIO_WEB_COPY.OVERVIEW.COL_LATENCY}>
                {getRunLatency(run)} {copy.MS}
              </TableCell>
              <TableCell data-label={STUDIO_WEB_COPY.OVERVIEW.COL_STATUS}>
                <StudioStatusPill
                  tone={resolveTelemetryStatusTone(run.status)}
                  label={run.status}
                />
              </TableCell>
              <TableCell className="studio-table-actions-cell" data-label={copy.DETAILS}>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`${copy.VIEW_DETAILS}: ${run.id}`}
                  onClick={() => onSelectRun(run)}
                >
                  {copy.VIEW_DETAILS}
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
