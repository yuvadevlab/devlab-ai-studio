import { describe, expect, it } from "vitest";
import { StudioStatusTone } from "@devlab-ai-studio/ui";
import { buildRunCostSparklinePoints, resolveErrorRateTone } from "./overview.helpers";

describe("overview helpers", () => {
  it("builds a cost sparkline from the latest runs in chronological order", () => {
    expect(
      buildRunCostSparklinePoints([
        { totalCostUsd: "0.2" },
        { totalCostUsd: "0.1" },
        { totalCostUsd: "0.3" },
      ]),
    ).toBe("1.0,2.0 37.0,15.3 73.0,8.7");
  });

  it("leaves the cost sparkline empty when no runs are available", () => {
    expect(buildRunCostSparklinePoints([])).toBe("");
  });

  it("treats missing telemetry as warning and any observed errors as error", () => {
    expect(resolveErrorRateTone(null)).toBe(StudioStatusTone.WARNING);
    expect(resolveErrorRateTone(0)).toBe(StudioStatusTone.SUCCESS);
    expect(resolveErrorRateTone(0.1)).toBe(StudioStatusTone.ERROR);
  });
});
