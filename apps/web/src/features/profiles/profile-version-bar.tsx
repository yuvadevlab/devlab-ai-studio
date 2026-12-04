"use client";

import { StudioSelectField, StudioStatusPill, StudioStatusTone } from "@devlab-ai-studio/ui";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import type { StudioProfile, StudioProfileVersion } from "@/lib/studio-api";

export interface ProfileVersionBarProps {
  activeProfile: StudioProfile | undefined;
  versions: StudioProfileVersion[];
  selectedVersion: StudioProfileVersion;
  isPublished: boolean;
  isDirty: boolean;
  hasArchivedModel?: boolean;
  onSelectVersion: (versionId: string) => void;
}

/** Version dropdown and publication/dirty status pills for the profile editor header. */
export function ProfileVersionBar({
  activeProfile,
  versions,
  selectedVersion,
  isPublished,
  isDirty,
  hasArchivedModel = false,
  onSelectVersion,
}: ProfileVersionBarProps) {
  const versionOptions = versions.map((ver) => {
    const isVerPublished = activeProfile?.publishedVersionId === ver.id;
    const tag = isVerPublished
      ? STUDIO_WEB_COPY.PROFILES.VERSION_PUBLISHED_TAG
      : STUDIO_WEB_COPY.PROFILES.VERSION_DRAFT_TAG;
    return { value: ver.id, label: `v${ver.version} · ${tag}` };
  });

  return (
    <div className="studio-profile-header-meta">
      <div className="studio-version-select">
        <StudioSelectField
          ariaLabel={STUDIO_WEB_COPY.PROFILES.VERSION_SELECT_LABEL}
          value={selectedVersion.id}
          onValueChange={onSelectVersion}
          options={versionOptions}
        />
      </div>
      <StudioStatusPill
        tone={isPublished ? StudioStatusTone.SUCCESS : StudioStatusTone.WARNING}
        label={
          isPublished
            ? STUDIO_WEB_COPY.PROFILES.PUBLISHED_BADGE
            : STUDIO_WEB_COPY.PROFILES.DRAFT_BADGE
        }
      />
      {hasArchivedModel && !isDirty ? (
        <StudioStatusPill
          tone={StudioStatusTone.ERROR}
          label={STUDIO_WEB_COPY.PROFILES.ARCHIVED_MODEL_BADGE}
        />
      ) : null}
      {isDirty ? (
        <StudioStatusPill
          tone={StudioStatusTone.STREAMING}
          label={STUDIO_WEB_COPY.PROFILES.UNSAVED_BADGE}
        />
      ) : null}
    </div>
  );
}
