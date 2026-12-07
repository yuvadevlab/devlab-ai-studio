"use client";

import { useQuery } from "@tanstack/react-query";
import { Show } from "@yuva-devlab/ui";
import { Button, EmptyState, LoadingState, Plus, StudioPageHeader } from "@devlab-ai-studio/ui";
import { StudioQueryKey } from "@/constants/routes.constants";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import { useActiveApp } from "@/lib/active-app";
import { useStudioAccess } from "@/lib/auth-roles";
import { fetchApps, fetchModels, fetchProfiles } from "@/lib/studio-api";
import { ProfileListPanel } from "./profile-list-panel";
import { ProfilePolicyEditor } from "./profile-policy-editor";
import { useProfileEditor, type FeatureFlagKey } from "./use-profile-editor";

/** Agent Profiles policy editor feature with versioned drafts and publishing. */
export function ProfilesFeature() {
  const { canWriteStudio: canWrite } = useStudioAccess();
  const { activeAppSlug } = useActiveApp();
  const { data: apps = [] } = useQuery({ queryKey: [StudioQueryKey.APPS], queryFn: fetchApps });
  const targetSlug = activeAppSlug || apps[0]?.slug || "";

  const { data: models = [] } = useQuery({
    queryKey: [StudioQueryKey.MODELS],
    queryFn: fetchModels,
  });

  const { data: profiles = [], isLoading } = useQuery({
    queryKey: [StudioQueryKey.PROFILES, targetSlug],
    queryFn: () => fetchProfiles(targetSlug),
    enabled: Boolean(targetSlug),
  });

  const editor = useProfileEditor(targetSlug, models, profiles);

  return (
    <div className="studio-page">
      <StudioPageHeader
        eyebrow={STUDIO_WEB_COPY.PROFILES.EYEBROW}
        title={STUDIO_WEB_COPY.PROFILES.TITLE}
        subtitle={STUDIO_WEB_COPY.PROFILES.SUBTITLE}
        action={
          <Show when={canWrite}>
            <Button onClick={editor.startNewProfile} disabled={!targetSlug}>
              <Plus size={15} /> {STUDIO_WEB_COPY.PROFILES.NEW_CTA}
            </Button>
          </Show>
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
        <div className="studio-profile-layout">
          <ProfileListPanel
            profiles={profiles}
            activeProfile={editor.activeProfile}
            selectedSlug={editor.selectedSlug}
            onSelectProfile={editor.selectProfile}
          />

          <ProfilePolicyEditor
            isNew={editor.isNew}
            readOnly={!canWrite}
            isDirty={editor.isDirty}
            isPublished={editor.isSelectedPublished}
            canUpdateDraftInPlace={editor.canUpdateDraftInPlace}
            activeProfile={editor.activeProfile}
            versions={editor.versions}
            selectedVersion={editor.selectedVersion}
            models={models}
            name={editor.resolvedName}
            slug={editor.resolvedSlug}
            primaryModelId={editor.resolvedPrimaryModelId}
            fastModelId={editor.resolvedFastModelId}
            qualityModelId={editor.resolvedQualityModelId}
            starterPrompts={editor.resolvedStarterPrompts}
            preset={editor.resolvedPreset}
            maxTurns={editor.resolvedMaxTurns}
            maxTokens={editor.resolvedMaxTokens}
            systemPrompt={editor.resolvedSystemPrompt}
            responseStyle={editor.resolvedResponseStyle}
            featureFlags={editor.resolvedFeatureFlags}
            fallbacks={editor.resolvedFallbacks}
            saving={editor.saving}
            onSelectVersion={editor.selectVersion}
            onNameChange={editor.setName}
            onSlugChange={editor.setSlug}
            onPrimaryModelChange={editor.setPrimaryModelId}
            onFastModelChange={editor.setFastModelId}
            onQualityModelChange={editor.setQualityModelId}
            onStarterPromptsChange={editor.setStarterPrompts}
            onPresetChange={editor.setPreset}
            onMaxTurnsChange={editor.setMaxTurns}
            onMaxTokensChange={editor.setMaxTokens}
            onSystemPromptChange={editor.setSystemPrompt}
            onResponseStyleChange={editor.setResponseStyle}
            onToggleFeature={(key: FeatureFlagKey, checked: boolean) =>
              editor.setFeatureFlags({ ...editor.resolvedFeatureFlags, [key]: checked })
            }
            onAddFallback={(id: string) => {
              if (id && !editor.resolvedFallbacks.includes(id)) {
                editor.setFallbacks([...editor.resolvedFallbacks, id]);
              }
            }}
            onRemoveFallback={(id: string) =>
              editor.setFallbacks(editor.resolvedFallbacks.filter((item) => item !== id))
            }
            onDiscard={editor.discardChanges}
            onSaveDraft={editor.saveDraft}
            onPublish={editor.publishSelected}
            onSaveAndPublish={editor.saveAndPublish}
          />
        </div>
      )}
    </div>
  );
}
