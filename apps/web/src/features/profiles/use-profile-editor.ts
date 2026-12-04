"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AgentCreativityPreset } from "@devlab-ai-studio/shared-types";
import type { ResponseStyleConfig } from "@devlab-ai-studio/validation";
import { toast } from "@devlab-ai-studio/ui";
import { StudioQueryKey } from "@/constants/routes.constants";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import { notifyStudioError } from "@/lib/studio-error";
import {
  createProfileVersion,
  publishProfileVersion,
  updateProfileVersion,
  type StudioModel,
  type StudioProfile,
  type StudioProfileVersion,
  type StudioStarterPrompt,
} from "@/lib/studio-api";
import {
  presetToTemperature,
  resolveProfileFields,
  type FeatureFlagKey,
} from "./profile-editor.helpers";

export type { FeatureFlagKey };

/** Manages profile & version selection, dirty tracking, draft updates, and publishing. */
export function useProfileEditor(
  targetSlug: string,
  models: StudioModel[],
  profiles: StudioProfile[],
) {
  const queryClient = useQueryClient();
  const [selectedSlug, setSelectedSlug] = useState("");
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const isNew = selectedSlug === "__new__";

  const activeProfile: StudioProfile | undefined = isNew
    ? undefined
    : (profiles.find((p) => p.slug === selectedSlug) ?? profiles[0]);

  const versions = activeProfile?.versions ?? [];
  const defaultVersion =
    versions.find((v) => v.id === activeProfile?.publishedVersionId) ?? versions[0];
  const selectedVersion: StudioProfileVersion | undefined = isNew
    ? undefined
    : (versions.find((v) => v.id === selectedVersionId) ?? defaultVersion);
  const isSelectedPublished = Boolean(
    activeProfile && selectedVersion && activeProfile.publishedVersionId === selectedVersion.id,
  );

  const [name, setName] = useState<string | undefined>(undefined);
  const [slug, setSlug] = useState<string | undefined>(undefined);
  const [primaryModelId, setPrimaryModelId] = useState<string | undefined>(undefined);
  const [fastModelId, setFastModelId] = useState<string | null | undefined>(undefined);
  const [qualityModelId, setQualityModelId] = useState<string | null | undefined>(undefined);
  const [starterPrompts, setStarterPrompts] = useState<StudioStarterPrompt[] | undefined>(
    undefined,
  );
  const [preset, setPreset] = useState<AgentCreativityPreset | undefined>(undefined);
  const [maxTurns, setMaxTurns] = useState<number | undefined>(undefined);
  const [maxTokens, setMaxTokens] = useState<number | undefined>(undefined);
  const [systemPrompt, setSystemPrompt] = useState<string | undefined>(undefined);
  const [responseStyle, setResponseStyle] = useState<ResponseStyleConfig | null | undefined>(
    undefined,
  );
  const [featureFlags, setFeatureFlags] = useState<Record<FeatureFlagKey, boolean> | undefined>(
    undefined,
  );
  const [fallbacks, setFallbacks] = useState<string[] | undefined>(undefined);

  const resetOverrides = () => {
    setName(undefined);
    setSlug(undefined);
    setPrimaryModelId(undefined);
    setFastModelId(undefined);
    setQualityModelId(undefined);
    setStarterPrompts(undefined);
    setPreset(undefined);
    setMaxTurns(undefined);
    setMaxTokens(undefined);
    setSystemPrompt(undefined);
    setResponseStyle(undefined);
    setFeatureFlags(undefined);
    setFallbacks(undefined);
  };

  const resolved = resolveProfileFields(isNew, activeProfile, selectedVersion, models, {
    name,
    slug,
    primaryModelId,
    fastModelId,
    qualityModelId,
    starterPrompts,
    preset,
    maxTurns,
    maxTokens,
    systemPrompt,
    responseStyle,
    featureFlags,
    fallbacks,
  });

  const isDirty =
    isNew ||
    [
      name,
      slug,
      primaryModelId,
      fastModelId,
      qualityModelId,
      starterPrompts,
      preset,
      maxTurns,
      maxTokens,
      systemPrompt,
      responseStyle,
      featureFlags,
      fallbacks,
    ].some((val) => val !== undefined);

  const selectProfile = (profile: StudioProfile) => {
    setSelectedSlug(profile.slug);
    setSelectedVersionId(profile.publishedVersionId ?? profile.versions[0]?.id ?? "");
    resetOverrides();
  };

  const selectVersion = (versionId: string) => {
    setSelectedVersionId(versionId);
    resetOverrides();
  };

  const startNewProfile = () => {
    setSelectedSlug("__new__");
    setSelectedVersionId("");
    resetOverrides();
    setName("");
    setSlug("");
    setPrimaryModelId(models[0]?.id ?? "");
  };

  const buildVersionFields = (publish: boolean) => ({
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
    enabledToolNamespaces: [],
    systemPrompt: resolved.resolvedSystemPrompt,
    responseStyle: resolved.resolvedResponseStyle,
    publish,
  });

  const createMutation = useMutation({
    mutationFn: (publish: boolean) =>
      createProfileVersion(targetSlug, {
        slug: resolved.resolvedSlug.trim(),
        ...buildVersionFields(publish),
      }),
    onSuccess: (res, publish) => {
      setSelectedSlug(resolved.resolvedSlug.trim() || activeProfile?.slug || "");
      setSelectedVersionId(res.version.id);
      resetOverrides();
      void queryClient.invalidateQueries({ queryKey: [StudioQueryKey.PROFILES, targetSlug] });
      toast.success(
        publish
          ? STUDIO_WEB_COPY.PROFILES.VERSION_PUBLISHED
          : STUDIO_WEB_COPY.PROFILES.VERSION_CREATED,
      );
    },
    onError: (err: Error) => notifyStudioError(err),
  });

  const updateMutation = useMutation({
    mutationFn: (publish: boolean) =>
      updateProfileVersion(
        targetSlug,
        activeProfile!.slug,
        selectedVersion!.id,
        buildVersionFields(publish),
      ),
    onSuccess: (res, publish) => {
      setSelectedVersionId(res.version.id);
      resetOverrides();
      void queryClient.invalidateQueries({ queryKey: [StudioQueryKey.PROFILES, targetSlug] });
      toast.success(
        publish
          ? STUDIO_WEB_COPY.PROFILES.VERSION_PUBLISHED
          : STUDIO_WEB_COPY.PROFILES.VERSION_UPDATED,
      );
    },
    onError: (err: Error) => notifyStudioError(err),
  });

  const publishMutation = useMutation({
    mutationFn: ({ profileSlug, versionId }: { profileSlug: string; versionId: string }) =>
      publishProfileVersion(targetSlug, profileSlug, versionId),
    onSuccess: () => {
      resetOverrides();
      void queryClient.invalidateQueries({ queryKey: [StudioQueryKey.PROFILES, targetSlug] });
      toast.success(STUDIO_WEB_COPY.PROFILES.VERSION_PUBLISHED);
    },
    onError: (err: Error) => notifyStudioError(err),
  });

  const canUpdateDraftInPlace = Boolean(!isNew && selectedVersion && !isSelectedPublished);

  return {
    isNew,
    isDirty,
    isSelectedPublished,
    canUpdateDraftInPlace,
    selectedSlug,
    activeProfile,
    versions,
    selectedVersion,
    ...resolved,
    saving: createMutation.isPending || updateMutation.isPending || publishMutation.isPending,
    setName,
    setSlug,
    setPrimaryModelId,
    setFastModelId,
    setQualityModelId,
    setStarterPrompts,
    setPreset,
    setMaxTurns,
    setMaxTokens,
    setSystemPrompt,
    setResponseStyle,
    setFeatureFlags,
    setFallbacks,
    selectProfile,
    selectVersion,
    startNewProfile,
    discardChanges: resetOverrides,
    saveDraft: () =>
      canUpdateDraftInPlace ? updateMutation.mutate(false) : createMutation.mutate(false),
    publishSelected: () => {
      if (activeProfile && selectedVersion) {
        publishMutation.mutate({ profileSlug: activeProfile.slug, versionId: selectedVersion.id });
      }
    },
    saveAndPublish: () =>
      canUpdateDraftInPlace ? updateMutation.mutate(true) : createMutation.mutate(true),
  };
}
