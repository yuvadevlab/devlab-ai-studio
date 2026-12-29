/**
 * @file apps/web/src/constants/marketing-faqs.ts
 * @description Centralized FAQ pairs for DevLab AI Studio public landing pages.
 * @module @devlab-ai-studio/web/constants/marketing-faqs
 */

export const STUDIO_MARKETING_FAQS = [
  {
    question: "Which LLM providers does DevLab AI Studio support?",
    answer:
      "DevLab AI Studio supports OpenAI, Anthropic, Google Gemini, Groq, Ollama, and any OpenAI-compatible endpoint with AES-256-GCM encrypted API keys.",
  },
  {
    question: "How do consumer applications authenticate with the AI Gateway?",
    answer:
      "Consumer apps authenticate with DevLab Portal User JWTs (verified via RS256 JWKS), Portal M2M keys (dlk_*), or scoped SHA-256 app keys. The Gateway verifies every request and enforces monthly app budgets before streaming.",
  },
  {
    question: "Can I update agent prompts and routing without redeploying apps?",
    answer:
      "Yes. Agent profiles are versioned in the Control Plane. Publishing a new version updates Gateway routing and policy bounds within seconds.",
  },
  {
    question: "How do 3-tier model routing and automatic fallbacks work?",
    answer:
      "Each agent profile defines Primary, Fast, and Quality model tiers with an ordered fallback cascade. If an upstream provider returns a 429 rate limit or timeout, the Gateway automatically retries the next configured model without interrupting the consumer app.",
  },
  {
    question: "How does DevLab AI Studio enforce monthly spend budgets?",
    answer:
      "Every registered consumer app carries a monthly USD budget cap. The Gateway computes per-request token cost from the model pricing catalog and tracks month-to-date spend asynchronously before approving new streaming calls.",
  },
  {
    question: "Does the Gateway support local Ollama models alongside cloud providers?",
    answer:
      "Yes. Local Ollama endpoints and any OpenAI-compatible base URL can be mixed with OpenAI, Anthropic, Google Gemini, and Groq in the same routing catalog without changing consumer application code.",
  },
  {
    question: "How do I request access or a demo for DevLab AI Studio?",
    answer:
      "DevLab AI Studio uses invite-only access managed through DevLab Portal. Use the Request Access link in the footer to submit an access or demo request.",
  },
] as const;
