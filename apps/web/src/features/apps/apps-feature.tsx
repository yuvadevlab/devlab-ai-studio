"use client";

import { useMemo, useState, type SyntheticEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Show } from "@yuva-devlab/ui";
import {
  Button,
  ConfirmDialog,
  LoadingState,
  Plus,
  SearchInput,
  SecretRevealCard,
  StudioPageHeader,
  StudioPanel,
  toast,
} from "@devlab-ai-studio/ui";
import { StudioQueryKey, StudioWebDefaults } from "@/constants/routes.constants";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import { notifyStudioError } from "@/lib/studio-error";
import { useActiveApp } from "@/lib/active-app";
import { useStudioAccess } from "@/lib/auth-roles";
import {
  createApp,
  deleteApp,
  fetchApps,
  rotateAppKey,
  updateApp,
  type StudioConsumerApp,
} from "@/lib/studio-api";
import { AppDrawer } from "./app-drawer";
import { AppsTable } from "./apps-table";

/** Consumer apps registry feature with search, edit/create drawer, and key rotation. */
export function AppsFeature() {
  const { canWriteStudio } = useStudioAccess();
  const queryClient = useQueryClient();
  const { setActiveAppSlug } = useActiveApp();
  const [search, setSearch] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<StudioConsumerApp | null>(null);
  const [issuedKey, setIssuedKey] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [budget, setBudget] = useState(String(StudioWebDefaults.DEFAULT_MONTHLY_BUDGET_USD));
  const [isActive, setIsActive] = useState(true);
  const [confirmAction, setConfirmAction] = useState<{
    kind: "delete" | "rotate";
    slug: string;
  } | null>(null);

  const { data: apps = [], isLoading } = useQuery({
    queryKey: [StudioQueryKey.APPS],
    queryFn: fetchApps,
  });

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter(
      (app) => app.name.toLowerCase().includes(q) || app.slug.toLowerCase().includes(q),
    );
  }, [apps, search]);

  const createMutation = useMutation({
    mutationFn: () =>
      createApp({
        slug: slug.trim(),
        name: name.trim(),
        ownerEmail: ownerEmail.trim(),
        ...(endpoint.trim() ? { mcpEndpointUrl: endpoint.trim() } : {}),
        monthlyBudgetUsd: Number(budget) || StudioWebDefaults.DEFAULT_MONTHLY_BUDGET_USD,
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: [StudioQueryKey.APPS] });
      setIssuedKey(res.appKey);
      setActiveAppSlug(res.app.slug);
      setDrawerOpen(false);
      toast.success(STUDIO_WEB_COPY.APPS.APP_CREATED);
    },
    onError: (err: Error) => notifyStudioError(err),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      updateApp(editing?.slug ?? "", {
        name: name.trim(),
        ownerEmail: ownerEmail.trim(),
        mcpEndpointUrl: endpoint.trim() || null,
        monthlyBudgetUsd: Number(budget) || StudioWebDefaults.DEFAULT_MONTHLY_BUDGET_USD,
        isActive,
      }),
    onSuccess: () => {
      setConfirmAction(null);
      void queryClient.invalidateQueries({ queryKey: [StudioQueryKey.APPS] });
      setDrawerOpen(false);
      toast.success(STUDIO_WEB_COPY.APPS.APP_UPDATED);
    },
    onError: (err: Error) => notifyStudioError(err),
  });

  const deleteMutation = useMutation({
    mutationFn: (appSlug: string) => deleteApp(appSlug),
    onSuccess: () => {
      setConfirmAction(null);
      void queryClient.invalidateQueries({ queryKey: [StudioQueryKey.APPS] });
      toast.success(STUDIO_WEB_COPY.APPS.APP_DELETED);
    },
    onError: (err: Error) => notifyStudioError(err),
  });

  const rotateMutation = useMutation({
    mutationFn: (appSlug: string) => rotateAppKey(appSlug),
    onSuccess: (res) => {
      setConfirmAction(null);
      setIssuedKey(res.appKey);
      void navigator.clipboard?.writeText(res.appKey).catch(() => undefined);
      toast.success(STUDIO_WEB_COPY.APPS.KEY_ROTATED);
    },
    onError: (err: Error) => notifyStudioError(err),
  });

  const openDrawer = (app?: StudioConsumerApp) => {
    setEditing(app ?? null);
    setName(app?.name ?? "");
    setSlug(app?.slug ?? "");
    setOwnerEmail(app?.ownerEmail ?? "");
    setEndpoint(app?.mcpEndpointUrl ?? "");
    setBudget(String(app?.monthlyBudgetUsd ?? StudioWebDefaults.DEFAULT_MONTHLY_BUDGET_USD));
    setIsActive(app?.isActive ?? true);
    setDrawerOpen(true);
  };

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (editing) {
      updateMutation.mutate();
    } else {
      createMutation.mutate();
    }
  };

  return (
    <div className="studio-page">
      <StudioPageHeader
        eyebrow={STUDIO_WEB_COPY.APPS.EYEBROW}
        title={STUDIO_WEB_COPY.APPS.TITLE}
        count={apps.length}
        subtitle={STUDIO_WEB_COPY.APPS.SUBTITLE}
        action={
          <Show when={canWriteStudio}>
            <Button onClick={() => openDrawer()}>
              <Plus size={15} /> {STUDIO_WEB_COPY.APPS.ADD_CTA}
            </Button>
          </Show>
        }
      />

      <Show when={issuedKey}>
        {(secret) => (
          <SecretRevealCard
            title={STUDIO_WEB_COPY.APPS.KEY_REVEAL_TITLE}
            secret={secret}
            warningMessage={STUDIO_WEB_COPY.APPS.KEY_REVEAL_WARNING}
          />
        )}
      </Show>

      <StudioPanel
        title={STUDIO_WEB_COPY.APPS.PANEL_TITLE}
        description={STUDIO_WEB_COPY.APPS.PANEL_SUBTITLE}
        headerAction={
          <SearchInput
            wrapperClassName="studio-search-box"
            aria-label={STUDIO_WEB_COPY.APPS.SEARCH_PLACEHOLDER}
            placeholder={STUDIO_WEB_COPY.APPS.SEARCH_PLACEHOLDER}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        }
      >
        <Show
          when={!isLoading}
          fallback={<LoadingState message={STUDIO_WEB_COPY.COMMON.LOADING} />}
        >
          <AppsTable
            apps={filteredApps}
            readOnly={!canWriteStudio}
            onCreate={() => openDrawer()}
            onEdit={openDrawer}
            onRotateKey={(appSlug) => setConfirmAction({ kind: "rotate", slug: appSlug })}
            onDelete={(appSlug) => setConfirmAction({ kind: "delete", slug: appSlug })}
          />
        </Show>
      </StudioPanel>

      <AppDrawer
        open={drawerOpen}
        editing={editing}
        name={name}
        slug={slug}
        ownerEmail={ownerEmail}
        endpoint={endpoint}
        budget={budget}
        isActive={isActive}
        pending={createMutation.isPending || updateMutation.isPending}
        onNameChange={setName}
        onSlugChange={setSlug}
        onOwnerEmailChange={setOwnerEmail}
        onEndpointChange={setEndpoint}
        onBudgetChange={setBudget}
        onActiveChange={setIsActive}
        onClose={() => setDrawerOpen(false)}
        onSubmit={handleSubmit}
      />

      <ConfirmDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        title={
          confirmAction?.kind === "rotate"
            ? STUDIO_WEB_COPY.APPS.CONFIRM_ROTATE_TITLE(confirmAction.slug)
            : STUDIO_WEB_COPY.APPS.CONFIRM_DELETE_TITLE(confirmAction?.slug ?? "")
        }
        description={
          confirmAction?.kind === "rotate"
            ? STUDIO_WEB_COPY.APPS.CONFIRM_ROTATE_DESC
            : STUDIO_WEB_COPY.APPS.CONFIRM_DELETE_DESC
        }
        confirmText={
          confirmAction?.kind === "rotate"
            ? STUDIO_WEB_COPY.APPS.CONFIRM_ROTATE_CTA
            : STUDIO_WEB_COPY.APPS.CONFIRM_DELETE_CTA
        }
        cancelText={STUDIO_WEB_COPY.COMMON.CANCEL}
        destructive
        onConfirm={() => {
          if (!confirmAction) return;
          if (confirmAction.kind === "rotate") rotateMutation.mutate(confirmAction.slug);
          else deleteMutation.mutate(confirmAction.slug);
        }}
      />
    </div>
  );
}
