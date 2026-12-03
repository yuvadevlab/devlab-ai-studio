"use client";

import { StudioFormField, StudioSelectField } from "@devlab-ai-studio/ui";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import type { StudioModel } from "@/lib/studio-api";

export interface TierModelsSelectorProps {
  models: StudioModel[];
  primaryModelId: string;
  fastModelId?: string | null;
  qualityModelId?: string | null;
  onPrimaryModelChange: (id: string) => void;
  onFastModelChange: (id: string) => void;
  onQualityModelChange: (id: string) => void;
}

/** 3-tier performance model selector for fast, primary/balanced, and quality tiers. */
export function TierModelsSelector({
  models,
  primaryModelId,
  fastModelId,
  qualityModelId,
  onPrimaryModelChange,
  onFastModelChange,
  onQualityModelChange,
}: TierModelsSelectorProps) {
  const modelOptions = models.map((m) => ({
    value: m.id,
    label: `${m.displayName} (${m.modelId})`,
  }));

  const fallbackOption = {
    value: "",
    label: STUDIO_WEB_COPY.PROFILES.FIELD_TIER_DEFAULT_HINT,
  };

  return (
    <div className="studio-tier-section">
      <div className="studio-tier-header">
        <span className="studio-tier-title">{STUDIO_WEB_COPY.PROFILES.FIELD_MODEL}</span>
        <span className="studio-tier-subtitle">
          {STUDIO_WEB_COPY.PROFILES.FIELD_TIER_DEFAULT_HINT}
        </span>
      </div>
      <div className="studio-tier-grid">
        <StudioFormField label={STUDIO_WEB_COPY.PROFILES.FIELD_MODEL_PRIMARY}>
          <StudioSelectField
            value={primaryModelId || models[0]?.id || ""}
            onValueChange={onPrimaryModelChange}
            options={modelOptions}
          />
        </StudioFormField>

        <StudioFormField
          label={STUDIO_WEB_COPY.PROFILES.FIELD_MODEL_FAST}
          hint={STUDIO_WEB_COPY.PROFILES.FIELD_TIER_DEFAULT_HINT}
        >
          <StudioSelectField
            value={fastModelId ?? ""}
            onValueChange={onFastModelChange}
            options={[fallbackOption, ...modelOptions]}
          />
        </StudioFormField>

        <StudioFormField
          label={STUDIO_WEB_COPY.PROFILES.FIELD_MODEL_QUALITY}
          hint={STUDIO_WEB_COPY.PROFILES.FIELD_TIER_DEFAULT_HINT}
        >
          <StudioSelectField
            value={qualityModelId ?? ""}
            onValueChange={onQualityModelChange}
            options={[fallbackOption, ...modelOptions]}
          />
        </StudioFormField>
      </div>
    </div>
  );
}
