"use client";

import {
  AppWindow,
  Button,
  Copy,
  EmptyState,
  Pencil,
  Plus,
  Show,
  StudioStatusPill,
  StudioStatusTone,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Trash2,
} from "@devlab-ai-studio/ui";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import type { StudioConsumerApp } from "@/lib/studio-api";

export interface AppsTableProps {
  apps: StudioConsumerApp[];
  readOnly?: boolean;
  onCreate: () => void;
  onEdit: (app: StudioConsumerApp) => void;
  onRotateKey: (slug: string) => void;
  onDelete: (slug: string) => void;
}

/** Table view for registered consumer apps backed by @yuva-devlab/ui Table. */
export function AppsTable({
  apps,
  readOnly = false,
  onCreate,
  onEdit,
  onRotateKey,
  onDelete,
}: AppsTableProps) {
  if (apps.length === 0) {
    return (
      <EmptyState
        icon={<AppWindow size={19} />}
        title={STUDIO_WEB_COPY.APPS.EMPTY_TITLE}
        description={STUDIO_WEB_COPY.APPS.EMPTY_DESC}
        action={
          <Show when={!readOnly}>
            <Button onClick={onCreate}>
              <Plus size={14} /> {STUDIO_WEB_COPY.APPS.ADD_CTA}
            </Button>
          </Show>
        }
      />
    );
  }

  return (
    <div className="studio-table-wrap">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{STUDIO_WEB_COPY.APPS.COL_NAME}</TableHead>
            <TableHead>{STUDIO_WEB_COPY.APPS.COL_SLUG}</TableHead>
            <TableHead>{STUDIO_WEB_COPY.APPS.COL_ENDPOINT}</TableHead>
            <TableHead>{STUDIO_WEB_COPY.APPS.COL_BUDGET}</TableHead>
            <TableHead>{STUDIO_WEB_COPY.APPS.COL_STATUS}</TableHead>
            <TableHead>{STUDIO_WEB_COPY.APPS.COL_CREATED}</TableHead>
            <Show when={!readOnly}>
              <TableHead>{STUDIO_WEB_COPY.APPS.COL_ACTIONS}</TableHead>
            </Show>
          </TableRow>
        </TableHeader>
        <TableBody>
          {apps.map((app) => (
            <TableRow key={app.id}>
              <TableCell data-label={STUDIO_WEB_COPY.APPS.COL_NAME}>{app.name}</TableCell>
              <TableCell className="studio-mono" data-label={STUDIO_WEB_COPY.APPS.COL_SLUG}>
                {app.slug}
              </TableCell>
              <TableCell className="studio-mono" data-label={STUDIO_WEB_COPY.APPS.COL_ENDPOINT}>
                {app.mcpEndpointUrl || "—"}
              </TableCell>
              <TableCell className="studio-mono" data-label={STUDIO_WEB_COPY.APPS.COL_BUDGET}>
                ${Number(app.monthlyBudgetUsd).toLocaleString()}
              </TableCell>
              <TableCell data-label={STUDIO_WEB_COPY.APPS.COL_STATUS}>
                <StudioStatusPill
                  tone={app.isActive ? StudioStatusTone.SUCCESS : StudioStatusTone.ERROR}
                  label={
                    app.isActive ? STUDIO_WEB_COPY.COMMON.ACTIVE : STUDIO_WEB_COPY.COMMON.INACTIVE
                  }
                />
              </TableCell>
              <TableCell className="studio-mono" data-label={STUDIO_WEB_COPY.APPS.COL_CREATED}>
                {new Date(app.createdAt).toLocaleDateString()}
              </TableCell>
              <Show when={!readOnly}>
                <TableCell
                  className="studio-table-actions-cell"
                  data-label={STUDIO_WEB_COPY.APPS.COL_ACTIONS}
                >
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`${STUDIO_WEB_COPY.COMMON.EDIT} ${app.name}`}
                    onClick={() => onEdit(app)}
                  >
                    <Pencil size={14} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`${STUDIO_WEB_COPY.APPS.ROTATE_KEY_ACTION} ${app.name}`}
                    onClick={() => onRotateKey(app.slug)}
                  >
                    <Copy size={14} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`${STUDIO_WEB_COPY.COMMON.DELETE} ${app.name}`}
                    onClick={() => onDelete(app.slug)}
                  >
                    <Trash2 size={14} />
                  </Button>
                </TableCell>
              </Show>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
