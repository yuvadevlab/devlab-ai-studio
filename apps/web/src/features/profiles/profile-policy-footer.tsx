"use client";

import { Button, Check, RotateCcw } from "@devlab-ai-studio/ui";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";

export interface ProfilePolicyFooterProps {
  isNew: boolean;
  isDirty: boolean;
  isPublished: boolean;
  canUpdateDraftInPlace: boolean;
  hasSelectedVersion: boolean;
  hasArchivedModel?: boolean;
  saving: boolean;
  onDiscard: () => void;
  onPublish: () => void;
  onSaveAndPublish: () => void;
}

/** Action bar for discarding, saving drafts, publishing versions, or saving & publishing. */
export function ProfilePolicyFooter({
  isNew,
  isDirty,
  isPublished,
  canUpdateDraftInPlace,
  hasSelectedVersion,
  hasArchivedModel = false,
  saving,
  onDiscard,
  onPublish,
  onSaveAndPublish,
}: ProfilePolicyFooterProps) {
  return (
    <div className="studio-policy-footer">
      <div>
        {!isNew && isDirty ? (
          <Button type="button" variant="ghost" disabled={saving} onClick={onDiscard}>
            <RotateCcw size={13} /> {STUDIO_WEB_COPY.PROFILES.DISCARD}
          </Button>
        ) : null}
      </div>
      <div className="studio-policy-footer-actions">
        <Button type="submit" variant="outline" disabled={saving || (!isDirty && !isNew)}>
          {canUpdateDraftInPlace || isNew
            ? STUDIO_WEB_COPY.PROFILES.SAVE_DRAFT
            : STUDIO_WEB_COPY.PROFILES.SAVE_NEW_VERSION}
        </Button>
        {!isNew && hasSelectedVersion && !isPublished && !isDirty ? (
          <Button
            type="button"
            variant="outline"
            disabled={saving || hasArchivedModel}
            onClick={onPublish}
          >
            <Check size={14} /> {STUDIO_WEB_COPY.PROFILES.PUBLISH_VERSION}
          </Button>
        ) : null}
        <Button
          type="button"
          disabled={saving || hasArchivedModel || (!isDirty && !isNew && isPublished)}
          onClick={onSaveAndPublish}
        >
          <Check size={14} /> {STUDIO_WEB_COPY.PROFILES.SAVE_AND_PUBLISH}
        </Button>
      </div>
    </div>
  );
}
