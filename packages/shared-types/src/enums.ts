/**
 * @file packages/shared-types/src/enums.ts
 * @description Canonical enums and constants for DevLab AI Studio.
 * @module @devlab-ai-studio/shared-types/enums
 */

/** Named creativity / determinism presets configurable per app profile. */
export const AgentCreativityPreset = {
  ANALYTICAL: "analytical",
  BALANCED: "balanced",
  CREATIVE: "creative",
} as const;

export type AgentCreativityPreset =
  (typeof AgentCreativityPreset)[keyof typeof AgentCreativityPreset];

/** Model performance tiers supported by AI profiles. */
export const ModelPerformanceTier = {
  FAST: "fast",
  PRIMARY: "primary",
  QUALITY: "quality",
} as const;

export type ModelPerformanceTier = (typeof ModelPerformanceTier)[keyof typeof ModelPerformanceTier];

/** Default temperature mapped to each {@link AgentCreativityPreset}. */
export const CREATIVITY_TEMPERATURE_MAP: Record<AgentCreativityPreset, number> = {
  [AgentCreativityPreset.ANALYTICAL]: 0.1,
  [AgentCreativityPreset.BALANCED]: 0.4,
  [AgentCreativityPreset.CREATIVE]: 0.8,
};

/** 3-tier performance execution tiers. */
export const AgentModelTier = {
  FAST: "fast",
  BALANCED: "balanced",
  QUALITY: "quality",
} as const;

export type AgentModelTier = (typeof AgentModelTier)[keyof typeof AgentModelTier];

/** Starter prompt definition configured per profile and shown dynamically in consumer chat UIs. */
export interface StarterPromptItem {
  label: string;
  prompt: string;
  icon?: string;
}

/** Canonical service metadata constants. */
export const STUDIO_CONFIG = {
  APP_ID: "devlab-ai-studio",
  API_PREFIX: "api/v1",
  HEALTH_ROUTE: "health",
  DOCS_ROUTE: "api/docs",
} as const;
