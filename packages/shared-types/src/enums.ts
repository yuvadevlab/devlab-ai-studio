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

/** Canonical provider slugs supported by DevLab AI Studio. */
export const ProviderSlug = {
  OLLAMA: "ollama",
  GROQ: "groq",
  GOOGLE: "google",
  OPENAI: "openai",
  ANTHROPIC: "anthropic",
  CLINE: "cline",
} as const;

export type ProviderSlug = (typeof ProviderSlug)[keyof typeof ProviderSlug];

/** Gateway caller authentication classification. */
export const GatewayCallerType = {
  APP_KEY: "app_key",
  M2M: "m2m",
  USER: "user",
} as const;

export type GatewayCallerType = (typeof GatewayCallerType)[keyof typeof GatewayCallerType];

/** Canonical service metadata constants. */
export const STUDIO_CONFIG = {
  APP_ID: "devlab-ai-studio",
  PORTAL_APP_ID: "ai-studio",
  APP_ALIASES: ["devlab-ai-studio", "ai-studio"] as readonly string[],
  API_SERVICE_NAME: "devlab-ai-studio-api",
  GATEWAY_SERVICE_NAME: "devlab-ai-studio-gateway",
  DEFAULT_USER_ID: "studio-user",
  PORTAL_SYNC_EMAIL: "portal-sync@yuvadevlab.com",
  API_PREFIX: "api/v1",
  HEALTH_ROUTE: "health",
  DOCS_ROUTE: "api/docs",
} as const;
