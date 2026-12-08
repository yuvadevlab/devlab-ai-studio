import { afterEach, describe, expect, it, vi } from "vitest";
import { ProviderSlug } from "@devlab-ai-studio/shared-types";
import type { ResolvedModelTarget } from "@devlab-ai-studio/validation";
import { executeToolAwareModelStream } from "./llm-tool-stream.executor";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("executeToolAwareModelStream", () => {
  it.each([
    { provider: ProviderSlug.GOOGLE, sendsCacheKey: false },
    { provider: ProviderSlug.OPENAI, sendsCacheKey: true },
  ])("includes prompt cache key only for $provider", async ({ provider, sendsCacheKey }) => {
    let requestBody: Record<string, unknown> | undefined;
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response("bad request", { status: 400 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const target: ResolvedModelTarget = {
      id: "model-id",
      providerId: "provider-id",
      provider,
      modelId: "model-name",
      baseUrl: "https://provider.example/v1",
      apiKey: "test-key",
      inputCostPer1M: 0,
      outputCostPer1M: 0,
      contextWindow: 8192,
    };

    await expect(
      executeToolAwareModelStream(
        target,
        {
          messages: [{ role: "user", content: "hello" }],
          tools: [{ name: "accounts.list", description: "List accounts", inputSchema: {} }],
          temperature: 0,
          maxTokens: 100,
          promptCacheKey: "conversation-id",
        },
        {
          signal: new AbortController().signal,
          onDelta: vi.fn(),
          onReasoning: vi.fn(),
        },
      ),
    ).rejects.toThrow("Model stream HTTP 400");

    expect(requestBody).toBeDefined();
    if (sendsCacheKey) expect(requestBody).toHaveProperty("prompt_cache_key", "conversation-id");
    else expect(requestBody).not.toHaveProperty("prompt_cache_key");
  });
});
