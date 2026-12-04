"use client";

import { useState } from "react";
import { Button, Input, Plus, Sparkles, StudioInfoButton, Trash2 } from "@devlab-ai-studio/ui";
import { STUDIO_INFO_COPY } from "@/constants/ui-copy-info";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import type { StudioStarterPrompt } from "@/lib/studio-api.types";

export interface StarterPromptsManagerProps {
  prompts: StudioStarterPrompt[];
  onChange: (prompts: StudioStarterPrompt[]) => void;
}

export function StarterPromptsManager({ prompts, onChange }: StarterPromptsManagerProps) {
  const [label, setLabel] = useState("");
  const [prompt, setPrompt] = useState("");

  const handleAdd = () => {
    const trimmedLabel = label.trim();
    const trimmedPrompt = prompt.trim();
    if (!trimmedLabel || !trimmedPrompt) return;
    onChange([...prompts, { label: trimmedLabel, prompt: trimmedPrompt }]);
    setLabel("");
    setPrompt("");
  };

  const handleRemove = (index: number) => {
    onChange(prompts.filter((_, i) => i !== index));
  };

  return (
    <div className="studio-starter-prompts">
      <div className="studio-starter-header">
        <span className="studio-starter-title">
          <Sparkles size={12} aria-hidden="true" />
          {STUDIO_WEB_COPY.PROFILES.STARTER_PROMPTS_TITLE}
          <StudioInfoButton {...STUDIO_INFO_COPY.STARTER_PROMPTS} />
        </span>
        <span className="studio-starter-subtitle">
          {STUDIO_WEB_COPY.PROFILES.STARTER_PROMPTS_SUBTITLE}
        </span>
      </div>

      {prompts.length > 0 ? (
        <div className="studio-starter-list">
          {prompts.map((item, index) => (
            <div key={`${item.label}-${index}`} className="studio-starter-card">
              <div className="studio-starter-info">
                <span className="studio-starter-label">{item.label}</span>
                <span className="studio-starter-prompt">{item.prompt}</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="studio-starter-remove"
                aria-label={STUDIO_WEB_COPY.PROFILES.STARTER_PROMPTS_REMOVE}
                onClick={() => handleRemove(index)}
              >
                <Trash2 size={13} />
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <div className="studio-starter-empty">{STUDIO_WEB_COPY.PROFILES.STARTER_PROMPTS_EMPTY}</div>
      )}

      <div className="studio-starter-add-row">
        <Input
          placeholder={STUDIO_WEB_COPY.PROFILES.STARTER_PROMPTS_LABEL_PLACEHOLDER}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Input
          placeholder={STUDIO_WEB_COPY.PROFILES.STARTER_PROMPTS_PROMPT_PLACEHOLDER}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAdd();
            }
          }}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleAdd}
          disabled={!label.trim() || !prompt.trim()}
        >
          <Plus size={13} /> {STUDIO_WEB_COPY.PROFILES.STARTER_PROMPTS_ADD}
        </Button>
      </div>
    </div>
  );
}
