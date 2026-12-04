"use client";

import {
  DEFAULT_RESPONSE_STYLE,
  EmojiUsage,
  ResponseVerbosity,
  ResponseVoice,
  VisualHighlightMode,
} from "@devlab-ai-studio/shared-types";
import type { ResponseStyleConfig } from "@devlab-ai-studio/validation";
import { StudioFormField, StudioInfoButton, StudioSelectField } from "@devlab-ai-studio/ui";
import { STUDIO_INFO_COPY } from "@/constants/ui-copy-info";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";

export interface ResponseStyleEditorProps {
  value: ResponseStyleConfig | null;
  onChange: (next: ResponseStyleConfig) => void;
}

/**
 * 2x2 grid for configuring an agent profile's persona voice, verbosity, emoji usage,
 * and semantic visual highlighting mode.
 */
export function ResponseStyleEditor({ value, onChange }: ResponseStyleEditorProps) {
  const effective: ResponseStyleConfig = value ?? DEFAULT_RESPONSE_STYLE;
  const copy = STUDIO_WEB_COPY.PROFILES;

  const updateField = <K extends keyof ResponseStyleConfig>(
    key: K,
    fieldValue: ResponseStyleConfig[K],
  ) => {
    onChange({
      ...effective,
      [key]: fieldValue,
    });
  };

  const voiceOptions = Object.values(ResponseVoice).map((v) => ({
    value: v,
    label: copy.VOICE_LABELS[v],
  }));

  const verbosityOptions = Object.values(ResponseVerbosity).map((v) => ({
    value: v,
    label: copy.VERBOSITY_LABELS[v],
  }));

  const emojiOptions = Object.values(EmojiUsage).map((v) => ({
    value: v,
    label: copy.EMOJI_LABELS[v],
  }));

  const highlightOptions = Object.values(VisualHighlightMode).map((v) => ({
    value: v,
    label: copy.HIGHLIGHT_LABELS[v],
  }));

  return (
    <div className="studio-style-section">
      <div className="studio-tier-header">
        <span className="studio-tier-title studio-field-label">
          {copy.RESPONSE_STYLE_TITLE}
          <StudioInfoButton {...STUDIO_INFO_COPY.RESPONSE_STYLE} />
        </span>
        <span className="studio-tier-subtitle">{copy.RESPONSE_STYLE_SUBTITLE}</span>
      </div>
      <div className="studio-style-grid">
        <StudioFormField label={copy.FIELD_VOICE}>
          <StudioSelectField
            value={effective.voice}
            onValueChange={(val) => updateField("voice", val as ResponseVoice)}
            options={voiceOptions}
            ariaLabel={copy.FIELD_VOICE}
          />
        </StudioFormField>
        <StudioFormField label={copy.FIELD_VERBOSITY}>
          <StudioSelectField
            value={effective.verbosity}
            onValueChange={(val) => updateField("verbosity", val as ResponseVerbosity)}
            options={verbosityOptions}
            ariaLabel={copy.FIELD_VERBOSITY}
          />
        </StudioFormField>
        <StudioFormField label={copy.FIELD_EMOJI}>
          <StudioSelectField
            value={effective.emojiUsage}
            onValueChange={(val) => updateField("emojiUsage", val as EmojiUsage)}
            options={emojiOptions}
            ariaLabel={copy.FIELD_EMOJI}
          />
        </StudioFormField>
        <StudioFormField label={copy.FIELD_HIGHLIGHT}>
          <StudioSelectField
            value={effective.highlightMode}
            onValueChange={(val) => updateField("highlightMode", val as VisualHighlightMode)}
            options={highlightOptions}
            ariaLabel={copy.FIELD_HIGHLIGHT}
          />
        </StudioFormField>
      </div>
    </div>
  );
}
