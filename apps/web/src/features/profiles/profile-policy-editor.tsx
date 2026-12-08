"use client";

import type { SyntheticEvent } from "react";
import { AgentCreativityPreset, DEFAULT_AI_FEATURE_FLAGS } from "@devlab-ai-studio/shared-types";
import type { ResponseStyleConfig } from "@devlab-ai-studio/validation";
import {
  Button,
  Input,
  ReadOnlyBoundary,
  Show,
  Slider,
  SlidersHorizontal,
  StudioFormField,
  StudioInfoButton,
  StudioPanel,
  Switch,
  Textarea,
} from "@devlab-ai-studio/ui";
import { STUDIO_INFO_COPY } from "@/constants/ui-copy-info";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import type {
  StudioModel,
  StudioProfile,
  StudioProfileVersion,
  StudioStarterPrompt,
} from "@/lib/studio-api";
import { versionHasArchivedModel } from "./profile-editor.helpers";
import { FallbackModelsField } from "./fallback-models-field";
import { ProfilePolicyFooter } from "./profile-policy-footer";
import { ProfileVersionBar } from "./profile-version-bar";
import { ResponseStyleEditor } from "./response-style-editor";
import { StarterPromptsManager } from "./starter-prompts-manager";
import { TierModelsSelector } from "./tier-models-selector";

const CREATIVITY_PRESETS = [
  AgentCreativityPreset.ANALYTICAL,
  AgentCreativityPreset.BALANCED,
  AgentCreativityPreset.CREATIVE,
] as const;

type FeatureFlagKey = keyof typeof DEFAULT_AI_FEATURE_FLAGS;
const FEATURE_KEYS = Object.keys(DEFAULT_AI_FEATURE_FLAGS) as FeatureFlagKey[];

export interface ProfilePolicyEditorProps {
  isNew: boolean;
  readOnly?: boolean;
  isDirty: boolean;
  isPublished: boolean;
  canUpdateDraftInPlace: boolean;
  activeProfile: StudioProfile | undefined;
  versions: StudioProfileVersion[];
  selectedVersion: StudioProfileVersion | undefined;
  models: StudioModel[];
  name: string;
  slug: string;
  primaryModelId: string;
  fastModelId?: string | null;
  qualityModelId?: string | null;
  starterPrompts: StudioStarterPrompt[];
  preset: AgentCreativityPreset;
  maxTurns: number;
  maxTokens: number;
  systemPrompt: string;
  responseStyle: ResponseStyleConfig | null;
  featureFlags: Record<FeatureFlagKey, boolean>;
  fallbacks: string[];
  saving: boolean;
  onSelectVersion: (versionId: string) => void;
  onNameChange: (val: string) => void;
  onSlugChange: (val: string) => void;
  onPrimaryModelChange: (val: string) => void;
  onFastModelChange: (val: string) => void;
  onQualityModelChange: (val: string) => void;
  onStarterPromptsChange: (prompts: StudioStarterPrompt[]) => void;
  onPresetChange: (val: AgentCreativityPreset) => void;
  onMaxTurnsChange: (val: number) => void;
  onMaxTokensChange: (val: number) => void;
  onSystemPromptChange: (val: string) => void;
  onResponseStyleChange: (val: ResponseStyleConfig) => void;
  onToggleFeature: (key: FeatureFlagKey, checked: boolean) => void;
  onAddFallback: (id: string) => void;
  onRemoveFallback: (id: string) => void;
  onDiscard: () => void;
  onSaveDraft: () => void;
  onPublish: () => void;
  onSaveAndPublish: () => void;
}

/** Policy version editor panel with version selector, draft saving, and publish workflow. */
export function ProfilePolicyEditor(props: ProfilePolicyEditorProps) {
  const modelMap = new Map(props.models.map((m) => [m.id, m]));
  const hasArchivedModel = !props.isNew && versionHasArchivedModel(props.selectedVersion);
  const availableFallbacks = props.models
    .filter((m) => m.id !== props.primaryModelId && !props.fallbacks.includes(m.id))
    .map((m) => ({ value: m.id, label: m.displayName || m.modelId }));

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (props.readOnly) return;
    props.onSaveDraft();
  };

  return (
    <StudioPanel
      className="studio-profile-edit"
      title={
        props.isNew
          ? STUDIO_WEB_COPY.PROFILES.NEW_CTA
          : (props.activeProfile?.name ?? STUDIO_WEB_COPY.PROFILES.NEW_CTA)
      }
      description={props.activeProfile?.slug || props.slug || "—"}
      headerAction={
        !props.isNew && props.selectedVersion ? (
          <ProfileVersionBar
            activeProfile={props.activeProfile}
            versions={props.versions}
            selectedVersion={props.selectedVersion}
            isPublished={props.isPublished}
            isDirty={props.isDirty}
            hasArchivedModel={hasArchivedModel}
            onSelectVersion={props.onSelectVersion}
          />
        ) : null
      }
    >
      <form onSubmit={handleSubmit} className="studio-drawer-form">
        <ReadOnlyBoundary readOnly={props.readOnly}>
          <div className="studio-profile-grid">
            <StudioFormField label={STUDIO_WEB_COPY.PROFILES.FIELD_NAME}>
              <Input
                value={props.name}
                required
                onChange={(event) => props.onNameChange(event.target.value)}
              />
            </StudioFormField>
            <StudioFormField label={STUDIO_WEB_COPY.PROFILES.FIELD_SLUG}>
              <Input
                className="studio-mono"
                value={props.slug}
                required
                disabled={!props.isNew}
                onChange={(event) => props.onSlugChange(event.target.value)}
              />
            </StudioFormField>
          </div>

          <TierModelsSelector
            models={props.models}
            primaryModelId={props.primaryModelId}
            fastModelId={props.fastModelId}
            qualityModelId={props.qualityModelId}
            onPrimaryModelChange={props.onPrimaryModelChange}
            onFastModelChange={props.onFastModelChange}
            onQualityModelChange={props.onQualityModelChange}
          />

          <div className="studio-profile-grid">
            <StudioFormField label={STUDIO_WEB_COPY.PROFILES.FIELD_CREATIVITY}>
              <div className="studio-preset-group">
                {CREATIVITY_PRESETS.map((choice) => (
                  <Button
                    key={choice}
                    type="button"
                    size="sm"
                    variant={props.preset === choice ? "default" : "ghost"}
                    onClick={() => props.onPresetChange(choice)}
                  >
                    {choice}
                  </Button>
                ))}
              </div>
            </StudioFormField>
            <StudioFormField
              label={`${STUDIO_WEB_COPY.PROFILES.FIELD_MAX_TURNS}: ${props.maxTurns}`}
            >
              <Slider
                min={1}
                max={20}
                step={1}
                disabled={props.readOnly}
                value={[props.maxTurns]}
                onValueChange={([val]) => props.onMaxTurnsChange(val ?? 8)}
              />
            </StudioFormField>
            <StudioFormField
              label={`${STUDIO_WEB_COPY.PROFILES.FIELD_MAX_TOKENS}: ${props.maxTokens.toLocaleString()}`}
            >
              <Slider
                min={256}
                max={32768}
                step={256}
                disabled={props.readOnly}
                value={[props.maxTokens]}
                onValueChange={([val]) => props.onMaxTokensChange(val ?? 4096)}
              />
            </StudioFormField>
          </div>

          <StudioFormField label={STUDIO_WEB_COPY.PROFILES.FIELD_SYSTEM_PROMPT}>
            <Textarea
              className="studio-mono"
              value={props.systemPrompt}
              onChange={(event) => props.onSystemPromptChange(event.target.value)}
            />
          </StudioFormField>

          <ResponseStyleEditor value={props.responseStyle} onChange={props.onResponseStyleChange} />

          <div className="studio-field">
            <span className="studio-field-label">
              <SlidersHorizontal size={12} aria-hidden="true" />
              {STUDIO_WEB_COPY.PROFILES.FEATURE_FLAGS_TITLE}
              <StudioInfoButton {...STUDIO_INFO_COPY.FEATURE_FLAGS} />
            </span>
            <div className="studio-feature-list">
              {FEATURE_KEYS.map((key) => (
                <div className="studio-feature-row" key={key}>
                  <span>{key}</span>
                  <Switch
                    checked={props.featureFlags[key]}
                    onCheckedChange={(checked) => props.onToggleFeature(key, checked)}
                  />
                </div>
              ))}
            </div>
          </div>

          <FallbackModelsField
            fallbacks={props.fallbacks}
            modelMap={modelMap}
            availableFallbacks={availableFallbacks}
            onAddFallback={props.onAddFallback}
            onRemoveFallback={props.onRemoveFallback}
          />

          <StarterPromptsManager
            prompts={props.starterPrompts}
            onChange={props.onStarterPromptsChange}
          />
        </ReadOnlyBoundary>

        <Show when={!props.readOnly}>
          <ProfilePolicyFooter
            isNew={props.isNew}
            isDirty={props.isDirty}
            isPublished={props.isPublished}
            canUpdateDraftInPlace={props.canUpdateDraftInPlace}
            hasSelectedVersion={Boolean(props.selectedVersion)}
            hasArchivedModel={hasArchivedModel}
            saving={props.saving}
            onDiscard={props.onDiscard}
            onPublish={props.onPublish}
            onSaveAndPublish={props.onSaveAndPublish}
          />
        </Show>
      </form>
    </StudioPanel>
  );
}
