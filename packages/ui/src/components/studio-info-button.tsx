/**
 * @file packages/ui/src/components/studio-info-button.tsx
 * @description Compact info icon trigger that opens a detailed explanation modal.
 * @module @devlab-ai-studio/ui/studio-info-button
 */

"use client";

import { useState } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@yuva-devlab/ui";
import { Info } from "lucide-react";

export interface StudioInfoDetailItem {
  label: string;
  description: string;
}

export interface StudioInfoButtonProps {
  /** Modal title and accessible label for the trigger button. */
  title: string;
  /** Short 1-2 sentence overview shown under the modal title. */
  summary: string;
  /** Optional structured list of key-value explanations. */
  details?: readonly StudioInfoDetailItem[];
}

/** Compact info icon button that opens a detailed explanation dialog on click. */
export function StudioInfoButton({ title, summary, details }: StudioInfoButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="studio-info-btn"
        aria-label={`About ${title}`}
        title={`Learn more about ${title}`}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        <Info size={13} aria-hidden="true" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="lg" className="studio-info-modal">
          <DialogHeader className="studio-info-modal-header">
            <div className="studio-info-modal-title-row">
              <span className="studio-info-modal-badge" aria-hidden="true">
                <Info size={15} />
              </span>
              <DialogTitle className="studio-info-modal-title">{title}</DialogTitle>
            </div>
            <DialogDescription className="studio-info-modal-summary">{summary}</DialogDescription>
          </DialogHeader>
          {details && details.length > 0 ? (
            <DialogBody className="studio-info-modal-body">
              <div className="studio-info-modal-list">
                {details.map((item) => (
                  <div key={item.label} className="studio-info-modal-item">
                    <strong className="studio-info-modal-item-label">{item.label}</strong>
                    <p className="studio-info-modal-item-desc">{item.description}</p>
                  </div>
                ))}
              </div>
            </DialogBody>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
