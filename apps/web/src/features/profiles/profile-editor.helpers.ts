import {
  AgentCreativityPreset,
  DEFAULT_AI_FEATURE_FLAGS,
  DEFAULT_GENERIC_SYSTEM_PROMPT,
  DEFAULT_RESPONSE_STYLE,
} from "@devlab-ai-studio/shared-types";
import type { ResponseStyleConfig } from "@devlab-ai-studio/validation";
import type {
  StudioModel,
  StudioProfile,
  StudioProfileVersion,
  StudioStarterPrompt,
} from "@/lib/studio-api";

export type FeatureFlagKey = keyof typeof DEFAULT_AI_FEATURE_FLAGS;

/** Returns true if a version references any archived or inactive model/provider. */
export function versionHasArchivedModel(version?: StudioProfileVersion): boolean {
  if (!version) return false;
  return [version.primaryModel, version.fastModel, version.qualityModel].some(
    (m) => m && (!m.isActive || Boolean(m.archivedAt) || Boolean(m.provider?.archivedAt)),
  );
}

/** Maps a creativity preset to its canonical sampling temperature. */
export function presetToTemperature(preset: AgentCreativityPreset): number {
  if (preset === AgentCreativityPreset.CREATIVE) return 0.7;
  if (preset === AgentCreativityPreset.BALANCED) return 0.4;
  return 0.1;
}

/** Builds the API payload while retaining namespaces from the selected version. */
export function buildProfileVersionFields(
  resolved: ReturnType<typeof resolveProfileFields>,
  enabledToolNamespaces: string[],
  publish: boolean,
) {
  return {
    name: resolved.resolvedName.trim(),
    primaryModelId: resolved.resolvedPrimaryModelId,
    fastModelId: resolved.resolvedFastModelId || null,
    qualityModelId: resolved.resolvedQualityModelId || null,
    fallbackModelIds: resolved.resolvedFallbacks,
    starterPrompts: resolved.resolvedStarterPrompts,
    creativityPreset: resolved.resolvedPreset,
    temperature: presetToTemperature(resolved.resolvedPreset),
    maxTurns: resolved.resolvedMaxTurns,
    maxTokens: resolved.resolvedMaxTokens,
    featureFlags: resolved.resolvedFeatureFlags,
    enabledToolNamespaces,
    systemPrompt: resolved.resolvedSystemPrompt,
    responseStyle: resolved.resolvedResponseStyle,
    publish,
  };
}

/** Resolves effective form field values by layering local overrides onto the selected version. */
export function resolveProfileFields(
  isNew: boolean,
  activeProfile: StudioProfile | undefined,
  selectedVersion: StudioProfileVersion | undefined,
  models: StudioModel[],
  overrides: {
    name?: string;
    slug?: string;
    primaryModelId?: string;
    fastModelId?: string | null;
    qualityModelId?: string | null;
    starterPrompts?: StudioStarterPrompt[];
    preset?: AgentCreativityPreset;
    maxTurns?: number;
    maxTokens?: number;
    systemPrompt?: string;
    responseStyle?: ResponseStyleConfig | null;
    featureFlags?: Record<FeatureFlagKey, boolean>;
    fallbacks?: string[];
  },
) {
  return {
    resolvedName: overrides.name ?? (isNew ? "" : (activeProfile?.name ?? "")),
    resolvedSlug: overrides.slug ?? (isNew ? "" : (activeProfile?.slug ?? "")),
    resolvedPrimaryModelId:
      overrides.primaryModelId ?? selectedVersion?.primaryModelId ?? models[0]?.id ?? "",
    resolvedFastModelId:
      overrides.fastModelId !== undefined
        ? overrides.fastModelId
        : (selectedVersion?.fastModelId ?? null),
    resolvedQualityModelId:
      overrides.qualityModelId !== undefined
        ? overrides.qualityModelId
        : (selectedVersion?.qualityModelId ?? null),
    resolvedStarterPrompts:
      overrides.starterPrompts ??
      (Array.isArray(selectedVersion?.starterPrompts) ? selectedVersion.starterPrompts : []),
    resolvedPreset:
      overrides.preset ??
      (selectedVersion?.creativityPreset as AgentCreativityPreset | undefined) ??
      AgentCreativityPreset.ANALYTICAL,
    resolvedMaxTurns: overrides.maxTurns ?? selectedVersion?.maxTurns ?? 8,
    resolvedMaxTokens: overrides.maxTokens ?? selectedVersion?.maxTokens ?? 4096,
    resolvedSystemPrompt:
      overrides.systemPrompt ??
      selectedVersion?.systemPrompt ??
      (isNew ? DEFAULT_GENERIC_SYSTEM_PROMPT : ""),
    resolvedResponseStyle:
      overrides.responseStyle !== undefined
        ? overrides.responseStyle
        : (selectedVersion?.responseStyle ?? (isNew ? { ...DEFAULT_RESPONSE_STYLE } : null)),
    resolvedFeatureFlags: (overrides.featureFlags ?? {
      ...DEFAULT_AI_FEATURE_FLAGS,
      ...((selectedVersion?.featureFlags ?? {}) as Partial<Record<FeatureFlagKey, boolean>>),
    }) as Record<FeatureFlagKey, boolean>,
    resolvedFallbacks:
      overrides.fallbacks ??
      (Array.isArray(selectedVersion?.fallbackModelIds) ? selectedVersion.fallbackModelIds : []),
  };
}
