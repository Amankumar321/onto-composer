import { describe, expect, it } from "vitest";
import { ActionError } from "../../src/core/actions/presetActions";
import { checkDeletePreset, copyPreset, presetAssets } from "../../src/core/library";
import { loadPreset } from "../../src/core/schema/load";
import { demoWorkflow } from "../../src/demo/demoWorkflow";
import { loadDemo } from "../demo";

const { preset } = loadDemo();
const wf = demoWorkflow(preset, { id: "s", name: "s", values: {} });

describe("preset library", () => {
  it("save as copies the design under a new id and leaves the original alone", () => {
    const before = structuredClone(preset);
    const c = copyPreset(preset, "preset_copy", "Copy");
    expect(c.layers).toEqual(preset.layers);
    expect([c.id, c.name]).toEqual(["preset_copy", "Copy"]);
    expect(preset).toEqual(before);
    expect(loadPreset(c).ok).toBe(true);
  });

  it("a downloaded preset JSON loads back identical", () => {
    const r = loadPreset(JSON.stringify(preset));
    expect(r.ok && r.value).toEqual(preset);
  });

  it("lists the files a preset needs on its own (fonts + placeholders)", () => {
    const refs = presetAssets(preset);
    for (const f of preset.fonts) expect(refs).toContain(f.asset);
    expect(refs.length).toBe(new Set(refs).size);
  });

  it("refuses to delete the last preset or one a Composer uses", () => {
    const other = copyPreset(preset, "preset_b", "B");
    expect(() => checkDeletePreset({ [preset.id]: preset }, null, preset.id)).toThrow(/at least one/);
    expect(() => checkDeletePreset({ [preset.id]: preset, b: other }, wf, preset.id)).toThrow(ActionError);
    expect(() => checkDeletePreset({ [preset.id]: preset, preset_b: other }, wf, "preset_b")).not.toThrow();
  });
});
