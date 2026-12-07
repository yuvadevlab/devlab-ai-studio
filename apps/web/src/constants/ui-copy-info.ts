/**
 * @file apps/web/src/constants/ui-copy-info.ts
 * @description Detailed explanation modal copy for Studio info icons.
 * @module @devlab-ai-studio/web/constants/ui-copy-info
 */

import type { StudioInfoButtonProps } from "@devlab-ai-studio/ui";

export const STUDIO_INFO_COPY = {
  MODEL_TIERS: {
    title: "Model Routing Tiers",
    summary:
      "Assign specialized models per workload so Studio automatically routes each request to balance speed, reasoning depth, and token cost without changing consumer code.",
    details: [
      {
        label: "Primary (Balanced · Default)",
        description:
          "Used for standard multi-turn conversations, tool calling, and structured replies. Also acts as the automatic fallback whenever Fast or Quality is left as 'Inherit Primary Model'.",
      },
      {
        label: "Fast (Low Latency)",
        description:
          "Selected for lightweight, speed-critical requests such as page micro-insights, chat title generation, emoji suggestions, and quick classifications.",
      },
      {
        label: "Quality (Deep Reasoning)",
        description:
          "Selected for complex multi-step analysis, planning, financial/code audits, and high-stakes turns where accuracy matters more than latency.",
      },
    ],
  },
  CREATIVITY: {
    title: "Creativity Preset & Temperature",
    summary:
      "Controls how deterministic or exploratory the model's token sampling is during generation. Lower presets stay predictable; higher presets vary phrasing and ideas.",
    details: [
      {
        label: "ANALYTICAL (Temperature 0.1)",
        description:
          "Best for math, structured JSON, tool-call arguments, and factual lookups where consistent, repeatable answers are required.",
      },
      {
        label: "BALANCED (Temperature 0.4)",
        description:
          "Recommended default for conversational assistants: keeps facts accurate and tool calls reliable while sounding natural and engaging.",
      },
      {
        label: "CREATIVE (Temperature 0.7)",
        description:
          "Increases phrasing variety for brainstorming, summaries, and open-ended writing. Avoid for strict schema or tool-heavy profiles.",
      },
    ],
  },
  RESPONSE_STYLE: {
    title: "Persona & Visual Style",
    summary:
      "Centralizes how the assistant sounds and how answers are visually formatted across all consumer apps. The Studio Gateway compiles these choices into runtime system directives so no prompt code is needed in individual apps.",
    details: [
      {
        label: "Character & Tone",
        description:
          "Sets the assistant's personality: Neutral (model default), Friendly & Warm (approachable and encouraging), Caring & Empathetic (supportive and reassuring), Fun & Upbeat (lighthearted and energetic), Professional & Formal (executive and crisp), or Concise & Direct (zero fluff).",
      },
      {
        label: "Response Depth (Verbosity)",
        description:
          "Brief keeps replies short and scannable with bullet points; Balanced gives clear explanations with key context; Detailed provides thorough step-by-step breakdowns and examples.",
      },
      {
        label: "Emoji Usage",
        description:
          "None keeps output strictly text-only; Subtle allows 1–2 relevant emojis for section headers or warmth; Expressive uses emojis more freely to highlight wins, tips, and key points.",
      },
      {
        label: "Visual Highlighting",
        description:
          "Plain Markdown uses standard headings and lists; Bold Key Metrics & Terms emphasizes numbers, dates, and actions; Semantic Callouts instructs the model to emit [!TIP], [!NOTE], [!SUCCESS], [!WARNING], and [!IMPORTANT] blocks styled automatically with each app's theme colors.",
      },
      {
        label: "Backwards Compatibility",
        description:
          "If a legacy profile has no style configured, the Gateway leaves the consumer app's original prompt untouched. New profiles start with safe, domain-agnostic defaults you can customize anytime.",
      },
    ],
  },
  FEATURE_FLAGS: {
    title: "Profile Feature Flags",
    summary:
      "Runtime capabilities exposed to consumer apps when this profile version is resolved. Toggle features centrally without redeploying frontend apps.",
    details: [
      {
        label: "enableAgentMode",
        description:
          "Enables multi-step MCP tool execution, autonomous planning, and Human-in-the-Loop (HITL) approval cards before state-changing actions.",
      },
      {
        label: "showReasoning",
        description:
          "Streams model thinking and reasoning traces into the collapsible turn inspector so users can see how the answer was derived.",
      },
      {
        label: "showLiveConsole",
        description:
          "Exposes the live execution timeline, tool inputs/outputs, token counts, context window %, and latency metrics in the chat UI.",
      },
      {
        label: "parallelToolCalls",
        description:
          "Allows the model to invoke multiple independent read-only tools in a single turn, reducing total response time.",
      },
      {
        label: "followUpSuggestions / voiceInput",
        description:
          "Enables clickable follow-up prompt chips after each assistant turn and microphone voice input in supported chat composers.",
      },
    ],
  },
  FALLBACK_MODELS: {
    title: "Fallback Models (In Routing Order)",
    summary:
      "Ordered backup models tried automatically if the primary model fails, times out, or hits provider rate limits.",
    details: [
      {
        label: "Automatic Failover",
        description:
          "Triggered on upstream HTTP 429 (rate limit), 5xx provider outages, or request timeouts before returning an error to the user.",
      },
      {
        label: "Routing Order",
        description:
          "Models are attempted left-to-right. Place your fastest, highest-availability backup first so users experience minimal delay.",
      },
    ],
  },
  STARTER_PROMPTS: {
    title: "Dynamic Starter Prompts",
    summary:
      "Quick-start prompt chips served to consumer apps from Studio at runtime, allowing you to update onboarding suggestions without a frontend deploy.",
    details: [
      {
        label: "Short Label",
        description:
          "Concise text displayed on the clickable chip in the consumer chat empty state (e.g. 'Monthly Summary').",
      },
      {
        label: "Full Prompt",
        description:
          "The exact instruction sent to the AI Studio Gateway when the user clicks the chip. If empty, consumer apps fall back to their local defaults.",
      },
    ],
  },
} as const satisfies Record<string, StudioInfoButtonProps>;
