"use client";

import { Bot, StudioPanel, Text } from "@devlab-ai-studio/ui";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import type { StudioProfile } from "@/lib/studio-api";

export interface ProfileListPanelProps {
  profiles: StudioProfile[];
  activeProfile: StudioProfile | undefined;
  selectedSlug: string;
  onSelectProfile: (profile: StudioProfile) => void;
}

/** Left sidebar panel listing AI profiles for the active app. */
export function ProfileListPanel({
  profiles,
  activeProfile,
  selectedSlug,
  onSelectProfile,
}: ProfileListPanelProps) {
  return (
    <StudioPanel
      title={STUDIO_WEB_COPY.PROFILES.LIST_TITLE}
      description={`${profiles.length} ${STUDIO_WEB_COPY.PROFILES.CONFIGURE_LABEL}`}
      headerAction={
        <span className="studio-kpi-icon">
          <Bot size={14} />
        </span>
      }
    >
      <div className="studio-profile-list">
        {profiles.map((profile) => {
          const isSelected = selectedSlug !== "__new__" && activeProfile?.id === profile.id;
          return (
            <button
              key={profile.id}
              type="button"
              className={`studio-profile-item${isSelected ? " is-selected" : ""}`}
              onClick={() => onSelectProfile(profile)}
            >
              <Bot size={15} />
              <span>
                <Text as="strong">{profile.name}</Text>{" "}
                <Text as="small" className="studio-muted-label">
                  v{profile.versions[0]?.version ?? 1}
                </Text>
              </span>
            </button>
          );
        })}
      </div>
    </StudioPanel>
  );
}
