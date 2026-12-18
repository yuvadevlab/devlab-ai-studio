"use client";

import {
  StudioStatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@devlab-ai-studio/ui";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import type { StudioAgentRun } from "@/lib/studio-api";
import { resolveRunModel, resolveRunTone } from "./overview.helpers";

export function OverviewRunsTable({ runs }: { runs: StudioAgentRun[] }) {
  return (
    <div className="studio-table-wrap">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{STUDIO_WEB_COPY.OVERVIEW.COL_PROFILE}</TableHead>
            <TableHead>{STUDIO_WEB_COPY.OVERVIEW.COL_MODEL}</TableHead>
            <TableHead>{STUDIO_WEB_COPY.OVERVIEW.COL_TOKENS}</TableHead>
            <TableHead>{STUDIO_WEB_COPY.OVERVIEW.COL_COST}</TableHead>
            <TableHead>{STUDIO_WEB_COPY.OVERVIEW.COL_STATUS}</TableHead>
            <TableHead>{STUDIO_WEB_COPY.OVERVIEW.COL_LATENCY}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {runs.map((run) => (
            <TableRow key={run.id}>
              <TableCell className="studio-mono" data-label={STUDIO_WEB_COPY.OVERVIEW.COL_PROFILE}>
                {run.profile?.slug ?? run.profileSlug ?? "—"}
              </TableCell>
              <TableCell className="studio-mono" data-label={STUDIO_WEB_COPY.OVERVIEW.COL_MODEL}>
                {resolveRunModel(run)}
              </TableCell>
              <TableCell data-label={STUDIO_WEB_COPY.OVERVIEW.COL_TOKENS}>
                {(run.tokensIn + run.tokensOut).toLocaleString()}
              </TableCell>
              <TableCell className="studio-mono" data-label={STUDIO_WEB_COPY.OVERVIEW.COL_COST}>
                ${Number(run.totalCostUsd).toFixed(4)}
              </TableCell>
              <TableCell data-label={STUDIO_WEB_COPY.OVERVIEW.COL_STATUS}>
                <StudioStatusPill tone={resolveRunTone(run.status)} label={run.status} />
              </TableCell>
              <TableCell className="studio-mono" data-label={STUDIO_WEB_COPY.OVERVIEW.COL_LATENCY}>
                {run.durationMs ?? run.latencyMs ?? 0} ms
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
