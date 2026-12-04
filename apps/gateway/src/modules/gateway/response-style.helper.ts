/**
 * @file apps/gateway/src/modules/gateway/response-style.helper.ts
 * @description Compiles Studio responseStyle persona and visual formatting settings into system directives.
 */

import {
  EmojiUsage,
  ResponseVerbosity,
  ResponseVoice,
  VisualHighlightMode,
} from "@devlab-ai-studio/shared-types";
import type { ResponseStyleConfig } from "@devlab-ai-studio/validation";

const VOICE_INSTRUCTIONS: Record<ResponseVoice, string> = {
  [ResponseVoice.DEFAULT]: "",
  [ResponseVoice.FRIENDLY]: "Adopt a warm, approachable, and friendly tone.",
  [ResponseVoice.CARING]:
    "Be empathetic, supportive, and encouraging; celebrate user wins and soften warnings constructively.",
  [ResponseVoice.FUN]: "Keep the tone upbeat, engaging, and lightly playful while staying helpful.",
  [ResponseVoice.PROFESSIONAL]: "Maintain a clear, composed, and professional analyst tone.",
  [ResponseVoice.CONCISE]: "Be direct, crisp, and strictly to the point.",
};

const VERBOSITY_INSTRUCTIONS: Record<ResponseVerbosity, string> = {
  [ResponseVerbosity.BRIEF]: "Keep responses brief (1-3 concise sentences or short bullets).",
  [ResponseVerbosity.BALANCED]: "Use a balanced level of detail with scannable structure.",
  [ResponseVerbosity.DETAILED]: "Provide thorough, step-by-step explanations and context.",
};

const EMOJI_INSTRUCTIONS: Record<EmojiUsage, string> = {
  [EmojiUsage.NONE]: "Do not use emojis.",
  [EmojiUsage.SUBTLE]:
    "Use 1-2 relevant emojis sparingly in headings or key takeaways; never place emojis inside data tables or numbers.",
  [EmojiUsage.EXPRESSIVE]:
    "Use expressive emojis to add warmth and visual anchors for sections and highlights, keeping numbers clean.",
};

const HIGHLIGHT_INSTRUCTIONS: Record<VisualHighlightMode, string> = {
  [VisualHighlightMode.PLAIN]: "",
  [VisualHighlightMode.KEY_VALUES]:
    "Bold key numbers, dates, amounts, and primary action items for quick scanning.",
  [VisualHighlightMode.SEMANTIC_CALLOUTS]:
    "Bold key numbers, dates, and actions. For key takeaways or alerts, use GitHub-style callout blockquotes: `> [!TIP]`, `> [!NOTE]`, `> [!WARNING]`, or `> [!SUCCESS]`.",
};

/** Compiles optional Studio responseStyle settings into a concise system directive. */
export function compileResponseStyleDirective(style?: ResponseStyleConfig | null): string | null {
  if (!style) return null;
  const parts = [
    VOICE_INSTRUCTIONS[style.voice],
    VERBOSITY_INSTRUCTIONS[style.verbosity],
    EMOJI_INSTRUCTIONS[style.emojiUsage],
    HIGHLIGHT_INSTRUCTIONS[style.highlightMode],
  ].filter(Boolean);
  return parts.length > 0 ? `[Response Style & Persona]\n${parts.join(" ")}` : null;
}
