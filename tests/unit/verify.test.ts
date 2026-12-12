import { describe, expect, it } from "vitest";
import { canonicalJson } from "../../src/core/canonicalJson";
import { compareRuns, summarize } from "../../src/core/batch/verify";

describe("verify", () => {
  it("compares the second run with the first and with goldens where they exist", () => {
    const rows = compareRuns({ a: "1", b: "2", c: "3" }, { a: "1", b: "9", c: "3" }, { a: "1", b: "2" });
    expect(rows.map((r) => [r.name, r.sameAsFirst, r.matchesGolden])).toEqual([
      ["a", true, true],
      ["b", false, false],
      ["c", true, null],
    ]);
    expect(summarize(rows)).toEqual({ rows: 3, sameAsFirst: 2, goldenChecked: 2, matchesGolden: 1 });
  });

  it("canonical JSON ignores key order", () => {
    expect(canonicalJson({ b: 1, a: { d: [1, { z: 1, y: 2 }], c: null } })).toBe(canonicalJson({ a: { c: null, d: [1, { y: 2, z: 1 }] }, b: 1 }));
  });
});
