"use client";

import { Button, StudioInfoButton, StudioSelectField, Text, X } from "@devlab-ai-studio/ui";
import { STUDIO_INFO_COPY } from "@/constants/ui-copy-info";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import type { StudioModel } from "@/lib/studio-api";

export interface FallbackModelsFieldProps {
  fallbacks: string[];
  modelMap: Map<string, StudioModel>;
  availableFallbacks: Array<{ value: string; label: string }>;
  onAddFallback: (id: string) => void;
  onRemoveFallback: (id: string) => void;
}

/** Ordered fallback model chips + add-fallback selector for profile routing. */
export function FallbackModelsField({
  fallbacks,
  modelMap,
  availableFallbacks,
  onAddFallback,
  onRemoveFallback,
}: FallbackModelsFieldProps) {
  return (
    <div className="studio-field">
      <span className="studio-field-label">
        {STUDIO_WEB_COPY.PROFILES.FIELD_FALLBACKS}
        <Text as="small">{STUDIO_WEB_COPY.PROFILES.FIELD_FALLBACK_HINT}</Text>
        <StudioInfoButton {...STUDIO_INFO_COPY.FALLBACK_MODELS} />
      </span>
      <div className="studio-tag-row">
        {fallbacks.map((id) => {
          const model = modelMap.get(id);
          return (
            <span className="studio-tag" key={id}>
              <span className="studio-tag-text">
                {model ? `${model.displayName} (${model.modelId})` : id}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="studio-tag-remove"
                aria-label={`Remove ${model?.displayName ?? id}`}
                onClick={() => onRemoveFallback(id)}
              >
                <X size={11} />
              </Button>
            </span>
          );
        })}
        {availableFallbacks.length > 0 ? (
          <StudioSelectField
            value=""
            placeholder={STUDIO_WEB_COPY.PROFILES.FIELD_FALLBACK_PLACEHOLDER}
            options={availableFallbacks}
            onValueChange={onAddFallback}
          />
        ) : null}
      </div>
    </div>
  );
}
