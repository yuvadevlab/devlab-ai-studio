import { describe, it, expect } from "vitest";
import {
  accumulateToolCallDeltas,
  buildOpenAiTools,
  type RawToolCallAccumulator,
} from "./llm-tool-stream.helpers";
import { buildGatewayUsageEvent } from "./gateway-usage.helper";
import { SessionToolReadCache } from "./session-tool-cache.helper";
import { RunEventStoreService } from "./run-event-store.service";
import { AgentStreamEventType } from "@yuva-devlab/agent-protocol";
import type { ResolvedModelTarget } from "@devlab-ai-studio/validation";

describe("Gateway Core Primitives", () => {
  it("merges tool call delta when chunk 0 omits tc.id without splitting", () => {
    const toolAcc = new Map<string, RawToolCallAccumulator>();
    const idToAccKey = new Map<string, string>();

    accumulateToolCallDeltas(
      [{ index: 0, function: { name: "transactions_list", arguments: '{"limit":' } }],
      toolAcc,
      idToAccKey,
    );
    accumulateToolCallDeltas(
      [{ index: 0, id: "call_real_1", function: { arguments: "10}" } }],
      toolAcc,
      idToAccKey,
    );

    expect(toolAcc.size).toBe(1);
    const entry = toolAcc.get("0");
    expect(entry?.id).toBe("call_real_1");
    expect(entry?.name).toBe("transactions_list");
    expect(entry?.argumentsText).toBe('{"limit":10}');
  });

  it("sorts OpenAI tool schemas alphabetically for deterministic KV prefix pinning", () => {
    const { openAiTools } = buildOpenAiTools([
      { name: "transactions.list", description: "List tx", inputSchema: {} },
      { name: "accounts.list", description: "List acc", inputSchema: {} },
      { name: "budgets.get", description: "Get budget", inputSchema: {} },
    ]);

    expect(openAiTools.map((t) => t.function.name)).toEqual([
      "accounts_list",
      "budgets_get",
      "transactions_list",
    ]);
  });

  it("applies cachedTokens 75% discount in buildGatewayUsageEvent", () => {
    const target: ResolvedModelTarget = {
      id: "m-1",
      provider: "openai",
      providerId: "p-1",
      modelId: "gpt-4o",
      baseUrl: "https://api.openai.com/v1",
      inputCostPer1M: 2,
      outputCostPer1M: 8,
      contextWindow: 128_000,
    };

    const { costUsd } = buildGatewayUsageEvent({
      totalInputTokens: 1_000_000,
      totalCachedTokens: 800_000,
      totalOutputTokens: 0,
      totalReasoningTokens: 0,
      usedTarget: target,
      startedAt: Date.now() - 100,
      totalToolCalls: 0,
    });

    // 200k uncached * $2/1M = $0.40, 800k cached * $2/1M * 0.25 = $0.40 => $0.80
    expect(costUsd).toBeCloseTo(0.8, 4);
  });

  it("caches idempotent read MCP calls and invalidates scope on write tools", () => {
    const cache = new SessionToolReadCache();
    expect(cache.isReadCacheable("accounts.list")).toBe(true);
    expect(cache.isReadCacheable("transactions.create")).toBe(false);

    const sample = { isError: false, content: [{ type: "text", text: "ok" }] };
    cache.set("accounts.list", { limit: 10 }, sample, "conv-1", "ws-1");
    expect(cache.get("accounts.list", { limit: 10 }, "conv-1", "ws-1")).toEqual(sample);

    cache.invalidateScope("conv-1", "ws-1");
    expect(cache.get("accounts.list", { limit: 10 }, "conv-1", "ws-1")).toBeUndefined();
  });

  it("enforces HITL action version checks in RunEventStoreService", async () => {
    const store = new RunEventStoreService();
    store.createRun("run-1", "fin-ai");
    store.appendEvent("run-1", { type: AgentStreamEventType.RUN, runId: "run-1" });
    expect(store.getEventsAfter("run-1", 0)).toHaveLength(1);

    const decisionPromise = store.awaitActionDecision("run-1", "act-1", 2, "transactions.create");
    expect(store.resolveAction("run-1", "act-1", { approved: true }, 1).ok).toBe(false);
    expect(store.resolveAction("run-1", "act-1", { approved: true }, 2).ok).toBe(true);
    await expect(decisionPromise).resolves.toEqual({ approved: true });
  });
});
