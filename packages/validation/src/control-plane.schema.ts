/**
 * @file packages/validation/src/control-plane.schema.ts
 * @description Zod schemas for Provider, ModelCatalog, ConsumerApp, AiProfileVersion, and RunFeedback CRUD.
 * @module @devlab-ai-studio/validation/control-plane-schema
 */

import { z } from "zod";
import { KEBAB_SLUG_REGEX } from "@yuva-devlab/regex";
import {
  AgentCreativityPreset,
  CATALOG_BOUNDS,
  DEFAULT_AI_FEATURE_FLAGS,
  POLICY_BOUNDS,
  StudioFeedbackRating,
} from "@devlab-ai-studio/shared-types";
import { AppAiFeatureFlagsSchema, responseStyleSchema } from "./policy.schema";

const kebabSlugSchema = z
  .string()
  .min(CATALOG_BOUNDS.SLUG_MIN_LENGTH)
  .max(CATALOG_BOUNDS.SLUG_MAX_LENGTH)
  .regex(KEBAB_SLUG_REGEX);

export const upsertProviderSchema = z.object({
  slug: kebabSlugSchema,
  name: z.string().min(1).max(CATALOG_BOUNDS.NAME_MAX_LENGTH),
  baseUrl: z.string().url(),
  apiKey: z.string().min(CATALOG_BOUNDS.API_KEY_MIN_LENGTH).optional(),
  isActive: z.boolean().default(true),
});

export type UpsertProviderInput = z.infer<typeof upsertProviderSchema>;

export const updateProviderSchema = z.object({
  name: z.string().min(1).max(CATALOG_BOUNDS.NAME_MAX_LENGTH).optional(),
  baseUrl: z.string().url().optional(),
  apiKey: z.string().min(CATALOG_BOUNDS.API_KEY_MIN_LENGTH).optional(),
  isActive: z.boolean().optional(),
});

export type UpdateProviderInput = z.infer<typeof updateProviderSchema>;

export const upsertModelSchema = z.object({
  providerId: z.string().uuid(),
  modelId: z.string().min(1).max(CATALOG_BOUNDS.MODEL_ID_MAX_LENGTH),
  displayName: z.string().min(1).max(CATALOG_BOUNDS.MODEL_ID_MAX_LENGTH),
  capabilities: z.record(z.string(), z.boolean()).default({}),
  contextWindow: z
    .number()
    .int()
    .min(CATALOG_BOUNDS.MIN_CONTEXT_WINDOW)
    .max(CATALOG_BOUNDS.MAX_CONTEXT_WINDOW)
    .default(CATALOG_BOUNDS.DEFAULT_CONTEXT_WINDOW),
  inputCostPer1M: z
    .number()
    .min(
      CATALOG_BOUNDS.MIN_PLATFORM_COST_PER_1M,
      `Minimum platform input rate is $${CATALOG_BOUNDS.MIN_PLATFORM_COST_PER_1M}/1M tokens`,
    )
    .default(CATALOG_BOUNDS.DEFAULT_INPUT_COST_PER_1M),
  outputCostPer1M: z
    .number()
    .min(
      CATALOG_BOUNDS.MIN_PLATFORM_COST_PER_1M,
      `Minimum platform output rate is $${CATALOG_BOUNDS.MIN_PLATFORM_COST_PER_1M}/1M tokens`,
    )
    .default(CATALOG_BOUNDS.DEFAULT_OUTPUT_COST_PER_1M),
  isActive: z.boolean().default(true),
  isDeprecated: z.boolean().default(false),
});

export type UpsertModelInput = z.infer<typeof upsertModelSchema>;

export const createConsumerAppSchema = z.object({
  slug: kebabSlugSchema,
  name: z.string().min(1).max(CATALOG_BOUNDS.NAME_MAX_LENGTH),
  ownerEmail: z.string().email(),
  mcpEndpointUrl: z.string().url().optional(),
  monthlyBudgetUsd: z.number().positive().default(CATALOG_BOUNDS.DEFAULT_MONTHLY_BUDGET_USD),
});

export type CreateConsumerAppInput = z.infer<typeof createConsumerAppSchema>;

export const updateConsumerAppSchema = z.object({
  name: z.string().min(1).max(CATALOG_BOUNDS.NAME_MAX_LENGTH).optional(),
  ownerEmail: z.string().email().optional(),
  mcpEndpointUrl: z.string().url().nullable().optional(),
  monthlyBudgetUsd: z.number().positive().optional(),
  isActive: z.boolean().optional(),
});

export type UpdateConsumerAppInput = z.infer<typeof updateConsumerAppSchema>;

export const starterPromptSchema = z.object({
  label: z.string().min(1).max(CATALOG_BOUNDS.NAME_MAX_LENGTH),
  prompt: z.string().min(1).max(CATALOG_BOUNDS.STARTER_PROMPT_MAX_LENGTH),
  icon: z.string().max(CATALOG_BOUNDS.STARTER_PROMPT_ICON_MAX_LENGTH).optional(),
});

export type StarterPromptInput = z.infer<typeof starterPromptSchema>;

export const createProfileVersionSchema = z.object({
  slug: kebabSlugSchema,
  name: z.string().min(1).max(CATALOG_BOUNDS.NAME_MAX_LENGTH),
  primaryModelId: z.string().uuid(),
  fastModelId: z.string().uuid().optional().nullable(),
  qualityModelId: z.string().uuid().optional().nullable(),
  fallbackModelIds: z.array(z.string().uuid()).default([]),
  starterPrompts: z.array(starterPromptSchema).default([]),
  responseStyle: responseStyleSchema.optional().nullable(),
  creativityPreset: z
    .enum([
      AgentCreativityPreset.ANALYTICAL,
      AgentCreativityPreset.BALANCED,
      AgentCreativityPreset.CREATIVE,
    ])
    .default(AgentCreativityPreset.ANALYTICAL),
  temperature: z
    .number()
    .min(POLICY_BOUNDS.MIN_TEMPERATURE)
    .max(POLICY_BOUNDS.MAX_TEMPERATURE)
    .default(POLICY_BOUNDS.DEFAULT_TEMPERATURE),
  maxTurns: z
    .number()
    .int()
    .min(POLICY_BOUNDS.MIN_TURNS)
    .max(POLICY_BOUNDS.MAX_TURNS)
    .default(POLICY_BOUNDS.DEFAULT_TURNS),
  maxTokens: z
    .number()
    .int()
    .min(POLICY_BOUNDS.MIN_TOKENS)
    .max(POLICY_BOUNDS.MAX_TOKENS)
    .default(POLICY_BOUNDS.DEFAULT_TOKENS),
  featureFlags: AppAiFeatureFlagsSchema.default({ ...DEFAULT_AI_FEATURE_FLAGS }),
  enabledToolNamespaces: z.array(z.string()).default([]),
  systemPrompt: z.string().default(""),
  publish: z.boolean().default(true),
});

export type CreateProfileVersionInput = z.infer<typeof createProfileVersionSchema>;

export const updateProfileVersionSchema = createProfileVersionSchema
  .omit({ slug: true })
  .partial()
  .extend({
    publish: z.boolean().optional(),
  });

export type UpdateProfileVersionInput = z.infer<typeof updateProfileVersionSchema>;

export const publishProfileVersionSchema = z.object({
  versionId: z.string().uuid(),
});

export type PublishProfileVersionInput = z.infer<typeof publishProfileVersionSchema>;

export const submitRunFeedbackSchema = z.object({
  runId: z.string().uuid(),
  userId: z.string().min(1),
  rating: z.enum([StudioFeedbackRating.UP, StudioFeedbackRating.DOWN]),
  comment: z.string().max(CATALOG_BOUNDS.FEEDBACK_COMMENT_MAX_LENGTH).optional(),
});

export type SubmitRunFeedbackInput = z.infer<typeof submitRunFeedbackSchema>;

export const verifyAppKeySchema = z.object({
  appKey: z.string().min(1),
});

export type VerifyAppKeyInput = z.infer<typeof verifyAppKeySchema>;
