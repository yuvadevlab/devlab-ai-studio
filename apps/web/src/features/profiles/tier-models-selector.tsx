"use client";

import { StudioInfoButton, StudioSelectField } from "@devlab-ai-studio/ui";
import { STUDIO_INFO_COPY } from "@/constants/ui-copy-info";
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

/** 3-tier performance model selector for primary, fast, and quality routing tiers. */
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
    label: STUDIO_WEB_COPY.PROFILES.TIER_DEFAULT_OPTION,
  };

  const rows = [
    {
      key: "primary",
      name: STUDIO_WEB_COPY.PROFILES.TIER_PRIMARY_LABEL,
      tag: STUDIO_WEB_COPY.PROFILES.TIER_PRIMARY_TAG,
      value: primaryModelId || models[0]?.id || "",
      onChange: onPrimaryModelChange,
      options: modelOptions,
    },
    {
      key: "fast",
      name: STUDIO_WEB_COPY.PROFILES.TIER_FAST_LABEL,
      tag: STUDIO_WEB_COPY.PROFILES.TIER_FAST_TAG,
      value: fastModelId ?? "",
      onChange: onFastModelChange,
      options: [fallbackOption, ...modelOptions],
    },
    {
      key: "quality",
      name: STUDIO_WEB_COPY.PROFILES.TIER_QUALITY_LABEL,
      tag: STUDIO_WEB_COPY.PROFILES.TIER_QUALITY_TAG,
      value: qualityModelId ?? "",
      onChange: onQualityModelChange,
      options: [fallbackOption, ...modelOptions],
    },
  ];

  return (
    <div className="studio-tier-section">
      <div className="studio-tier-header">
        <span className="studio-tier-title studio-field-label">
          {STUDIO_WEB_COPY.PROFILES.TIERS_TITLE}
          <StudioInfoButton {...STUDIO_INFO_COPY.MODEL_TIERS} />
        </span>
        <span className="studio-tier-subtitle">{STUDIO_WEB_COPY.PROFILES.TIERS_SUBTITLE}</span>
      </div>
      <div className="studio-tier-list">
        {rows.map((row) => (
          <div key={row.key} className="studio-tier-row">
            <div className="studio-tier-meta">
              <span className="studio-tier-name">{row.name}</span>
              <span className="studio-tier-tag">{row.tag}</span>
            </div>
            <StudioSelectField
              value={row.value}
              onValueChange={row.onChange}
              options={row.options}
              ariaLabel={`${row.name} (${row.tag})`}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
