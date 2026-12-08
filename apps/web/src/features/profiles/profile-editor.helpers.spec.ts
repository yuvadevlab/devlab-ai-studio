import { describe, expect, it } from "vitest";
import { buildProfileVersionFields, resolveProfileFields } from "./profile-editor.helpers";

describe("buildProfileVersionFields", () => {
  it("preserves enabled tool namespaces in the saved policy", () => {
    const resolved = resolveProfileFields(true, undefined, undefined, [], {});

    const fields = buildProfileVersionFields(resolved, ["core", "finance"], true);

    expect(fields.enabledToolNamespaces).toEqual(["core", "finance"]);
    expect(fields.publish).toBe(true);
  });
});
