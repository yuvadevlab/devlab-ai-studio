import { CATALOG_BOUNDS } from "@devlab-ai-studio/shared-types";
import { StudioWebDefaults } from "@/constants/routes.constants";
import type { StudioModel, StudioProvider } from "@/lib/studio-api";

export const ALL_PROVIDERS_FILTER = "__all__";

export interface ModelDrawerDefaults {
  providerId: string;
  modelId: string;
  displayName: string;
  contextWindow: string;
  costIn: string;
  costOut: string;
  isDeprecated: boolean;
}

/** Derives initial form values when opening the model create/edit drawer. */
export function resolveModelDrawerDefaults(
  model: StudioModel | undefined,
  providers: StudioProvider[],
  scopedProvider: StudioProvider | undefined,
): ModelDrawerDefaults {
  return {
    providerId: model?.providerId ?? scopedProvider?.id ?? providers[0]?.id ?? "",
    modelId: model?.modelId ?? "",
    displayName: model?.displayName ?? "",
    contextWindow: String(model?.contextWindow ?? StudioWebDefaults.DEFAULT_MODEL_CONTEXT),
    costIn: String(
      model?.inputCostPer1M && Number(model.inputCostPer1M) > 0
        ? model.inputCostPer1M
        : CATALOG_BOUNDS.DEFAULT_INPUT_COST_PER_1M,
    ),
    costOut: String(
      model?.outputCostPer1M && Number(model.outputCostPer1M) > 0
        ? model.outputCostPer1M
        : CATALOG_BOUNDS.DEFAULT_OUTPUT_COST_PER_1M,
    ),
    isDeprecated: model?.isDeprecated ?? false,
  };
}

/** Filters catalog models by provider scope/dropdown and search term. */
export function filterStudioModels(
  models: StudioModel[],
  options: {
    providerSlug?: string;
    scopedProvider?: StudioProvider;
    providerFilter: string;
    search: string;
  },
): StudioModel[] {
  const { providerSlug, scopedProvider, providerFilter, search } = options;
  const term = search.trim().toLowerCase();

  return models.filter((model) => {
    if (providerSlug) {
      const matchesSlug = model.provider?.slug === providerSlug;
      const matchesId = scopedProvider ? model.providerId === scopedProvider.id : false;
      if (!matchesSlug && !matchesId) return false;
    } else if (providerFilter !== ALL_PROVIDERS_FILTER && model.providerId !== providerFilter) {
      return false;
    }

    if (!term) return true;
    return (
      model.displayName.toLowerCase().includes(term) ||
      model.modelId.toLowerCase().includes(term) ||
      (model.provider?.name.toLowerCase().includes(term) ?? false)
    );
  });
}
