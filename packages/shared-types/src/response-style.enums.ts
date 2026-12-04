/**
 * @file packages/shared-types/src/response-style.enums.ts
 * @description Generic, domain-agnostic persona and visual formatting options for Studio AI profiles.
 * @module @devlab-ai-studio/shared-types/response-style
 */

/** AI character / tone preset. */
export const ResponseVoice = {
  DEFAULT: "default",
  FRIENDLY: "friendly",
  CARING: "caring",
  FUN: "fun",
  PROFESSIONAL: "professional",
  CONCISE: "concise",
} as const;

export type ResponseVoice = (typeof ResponseVoice)[keyof typeof ResponseVoice];

/** Response length / density preference. */
export const ResponseVerbosity = {
  BRIEF: "brief",
  BALANCED: "balanced",
  DETAILED: "detailed",
} as const;

export type ResponseVerbosity = (typeof ResponseVerbosity)[keyof typeof ResponseVerbosity];

/** Emoji density in generated responses. */
export const EmojiUsage = {
  NONE: "none",
  SUBTLE: "subtle",
  EXPRESSIVE: "expressive",
} as const;

export type EmojiUsage = (typeof EmojiUsage)[keyof typeof EmojiUsage];

/** Visual emphasis & semantic highlight mode. */
export const VisualHighlightMode = {
  PLAIN: "plain",
  KEY_VALUES: "key_values",
  SEMANTIC_CALLOUTS: "semantic_callouts",
} as const;

export type VisualHighlightMode = (typeof VisualHighlightMode)[keyof typeof VisualHighlightMode];

/** Generic defaults pre-populated when creating a new profile in Studio. */
export const DEFAULT_RESPONSE_STYLE = {
  voice: ResponseVoice.FRIENDLY,
  verbosity: ResponseVerbosity.BALANCED,
  emojiUsage: EmojiUsage.SUBTLE,
  highlightMode: VisualHighlightMode.SEMANTIC_CALLOUTS,
} as const;

/** Generic domain-agnostic starter system prompt for new Studio profiles. */
export const DEFAULT_GENERIC_SYSTEM_PROMPT =
  "You are a helpful, accurate AI assistant. Provide clear, well-structured answers tailored to the user's request.";
