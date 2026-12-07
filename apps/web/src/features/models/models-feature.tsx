"use client";

import { useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Show } from "@yuva-devlab/ui";
import {
  Boxes,
  Button,
  ConfirmDialog,
  EmptyState,
  LoadingState,
  Plus,
  SearchInput,
  StudioPageHeader,
  StudioPanel,
  StudioSelectField,
  toast,
} from "@devlab-ai-studio/ui";
import { StudioQueryKey, StudioWebDefaults, StudioWebRoute } from "@/constants/routes.constants";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import {
  deleteModel,
  fetchModels,
  fetchProviders,
  upsertModel,
  type StudioModel,
} from "@/lib/studio-api";
import { useStudioAccess } from "@/lib/auth-roles";
import { notifyStudioError } from "@/lib/studio-error";
import { ModelFormDrawer } from "./model-drawer";
import { ModelsTable } from "./models-table";
import {
  ALL_PROVIDERS_FILTER,
  filterStudioModels,
  resolveModelDrawerDefaults,
} from "./models.helpers";

/** Model catalog screen displaying registered models, optionally scoped to a provider slug. */
export function ModelsFeature({ providerSlug }: { providerSlug?: string }) {
  const { canManagePlatform: isAdmin } = useStudioAccess();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [providerFilter, setProviderFilter] = useState<string>(ALL_PROVIDERS_FILTER);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<StudioModel | null>(null);

  const [providerId, setProviderId] = useState("");
  const [modelId, setModelId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [contextWindow, setContextWindow] = useState(
    String(StudioWebDefaults.DEFAULT_MODEL_CONTEXT),
  );
  const [costIn, setCostIn] = useState("0");
  const [costOut, setCostOut] = useState("0");
  const [isDeprecated, setIsDeprecated] = useState(false);
  const [confirmModel, setConfirmModel] = useState<{ id: string; name: string } | null>(null);

  const { data: providers = [] } = useQuery({
    queryKey: [StudioQueryKey.PROVIDERS],
    queryFn: fetchProviders,
  });

  const { data: models = [], isLoading } = useQuery({
    queryKey: [StudioQueryKey.MODELS],
    queryFn: fetchModels,
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      upsertModel({
        providerId,
        modelId: modelId.trim(),
        displayName: displayName.trim(),
        capabilities: {},
        contextWindow: Number(contextWindow) || StudioWebDefaults.DEFAULT_MODEL_CONTEXT,
        inputCostPer1M: Number(costIn) || 0,
        outputCostPer1M: Number(costOut) || 0,
        isActive: true,
        isDeprecated,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [StudioQueryKey.MODELS] });
      void queryClient.invalidateQueries({ queryKey: [StudioQueryKey.PROVIDERS] });
      toast.success(STUDIO_WEB_COPY.MODELS.MODEL_SAVED);
      setDrawerOpen(false);
    },
    onError: (err: Error) => notifyStudioError(err),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteModel(id),
    onSuccess: (res) => {
      setConfirmModel(null);
      void queryClient.invalidateQueries({ queryKey: [StudioQueryKey.MODELS] });
      void queryClient.invalidateQueries({ queryKey: [StudioQueryKey.PROVIDERS] });
      toast.success(
        res.archived ? STUDIO_WEB_COPY.MODELS.MODEL_ARCHIVED : STUDIO_WEB_COPY.MODELS.MODEL_DELETED,
      );
    },
    onError: (err: Error) => notifyStudioError(err),
  });

  const scopedProvider = providerSlug
    ? providers.find((provider) => provider.slug === providerSlug)
    : undefined;

  const openDrawer = (model?: StudioModel) => {
    const defaults = resolveModelDrawerDefaults(model, providers, scopedProvider);
    setEditing(model ?? null);
    setProviderId(defaults.providerId);
    setModelId(defaults.modelId);
    setDisplayName(defaults.displayName);
    setContextWindow(defaults.contextWindow);
    setCostIn(defaults.costIn);
    setCostOut(defaults.costOut);
    setIsDeprecated(defaults.isDeprecated);
    setDrawerOpen(true);
  };

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    saveMutation.mutate();
  };

  const filteredModels = filterStudioModels(models, {
    providerSlug,
    scopedProvider,
    providerFilter,
    search,
  });

  return (
    <div className="studio-page">
      <StudioPageHeader
        eyebrow={STUDIO_WEB_COPY.MODELS.EYEBROW}
        title={scopedProvider ? `${scopedProvider.name} models` : STUDIO_WEB_COPY.MODELS.TITLE}
        count={providerSlug ? filteredModels.length : models.length}
        subtitle={STUDIO_WEB_COPY.MODELS.SUBTITLE}
        action={
          <Show when={isAdmin}>
            <Button onClick={() => openDrawer()} disabled={providers.length === 0}>
              <Plus size={15} /> {STUDIO_WEB_COPY.MODELS.ADD_CTA}
            </Button>
          </Show>
        }
      />

      <StudioPanel
        title={scopedProvider ? scopedProvider.name : STUDIO_WEB_COPY.MODELS.TITLE}
        headerAction={
          <div className="studio-filter-controls">
            <Show
              when={Boolean(providerSlug)}
              fallback={
                <div className="studio-filter-box">
                  <StudioSelectField
                    ariaLabel={STUDIO_WEB_COPY.MODELS.FIELD_PROVIDER}
                    value={providerFilter}
                    onValueChange={setProviderFilter}
                    placeholder={STUDIO_WEB_COPY.MODELS.ALL_PROVIDERS}
                    options={[
                      { value: ALL_PROVIDERS_FILTER, label: STUDIO_WEB_COPY.MODELS.ALL_PROVIDERS },
                      ...providers.map((p) => ({ value: p.id, label: p.name })),
                    ]}
                  />
                </div>
              }
            >
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push(StudioWebRoute.MODELS)}
              >
                {STUDIO_WEB_COPY.MODELS.ALL_PROVIDERS}
              </Button>
            </Show>
            <SearchInput
              wrapperClassName="studio-search-box"
              aria-label={STUDIO_WEB_COPY.MODELS.SEARCH_PLACEHOLDER}
              placeholder={STUDIO_WEB_COPY.MODELS.SEARCH_PLACEHOLDER}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        }
      >
        <Show
          when={!isLoading}
          fallback={<LoadingState message={STUDIO_WEB_COPY.COMMON.LOADING} />}
        >
          <Show
            when={filteredModels.length > 0}
            fallback={
              <EmptyState
                icon={<Boxes size={19} />}
                title={STUDIO_WEB_COPY.MODELS.EMPTY_TITLE}
                description={STUDIO_WEB_COPY.MODELS.EMPTY_DESC}
                action={
                  <Show when={isAdmin && providers.length > 0}>
                    <Button onClick={() => openDrawer()}>
                      <Plus size={14} /> {STUDIO_WEB_COPY.MODELS.ADD_CTA}
                    </Button>
                  </Show>
                }
              />
            }
          >
            <ModelsTable
              models={filteredModels}
              deleting={deleteMutation.isPending}
              canManage={isAdmin}
              onEdit={openDrawer}
              onDelete={(id) => {
                const found = models.find((m) => m.id === id);
                setConfirmModel({ id, name: found?.displayName ?? id });
              }}
            />
          </Show>
        </Show>
      </StudioPanel>

      <ModelFormDrawer
        open={drawerOpen}
        editing={editing}
        providers={providers}
        providerId={providerId}
        modelId={modelId}
        displayName={displayName}
        contextWindow={contextWindow}
        costIn={costIn}
        costOut={costOut}
        isDeprecated={isDeprecated}
        pending={saveMutation.isPending}
        onProviderChange={setProviderId}
        onModelIdChange={setModelId}
        onDisplayNameChange={setDisplayName}
        onContextWindowChange={setContextWindow}
        onCostInChange={setCostIn}
        onCostOutChange={setCostOut}
        onDeprecatedChange={setIsDeprecated}
        onClose={() => setDrawerOpen(false)}
        onSubmit={handleSubmit}
      />

      <ConfirmDialog
        open={Boolean(confirmModel)}
        onOpenChange={(open) => {
          if (!open) setConfirmModel(null);
        }}
        title={STUDIO_WEB_COPY.MODELS.CONFIRM_DELETE_TITLE(confirmModel?.name ?? "")}
        description={STUDIO_WEB_COPY.MODELS.CONFIRM_DELETE_DESC}
        confirmText={STUDIO_WEB_COPY.MODELS.CONFIRM_DELETE_CTA}
        cancelText={STUDIO_WEB_COPY.COMMON.CANCEL}
        destructive
        onConfirm={() => {
          if (confirmModel) deleteMutation.mutate(confirmModel.id);
        }}
      />
    </div>
  );
}
