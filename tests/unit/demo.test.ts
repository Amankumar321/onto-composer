import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadPreset } from "../../src/core/schema/load";
import { loadDemo } from "../demo";

describe("demo assets", () => {
  const demo = loadDemo();
  it("manifest matches the files on disk (nothing changes silently)", () => {
    for (const [path, ref] of Object.entries(demo.manifest)) {
      const hex = createHash("sha256").update(readFileSync(`public/demo/${path}`)).digest("hex");
      expect(ref, path).toBe(`sha256:${hex}`);
    }
  });
  it("demo preset is a valid preset", () => {
    expect(loadPreset(demo.preset).ok).toBe(true);
  });
});
