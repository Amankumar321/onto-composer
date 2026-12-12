import { describe, expect, it } from "vitest";
import * as A from "../../src/core/actions/presetActions";
import { contentOf } from "../../src/core/schema/common";
import { loadPreset } from "../../src/core/schema/load";
import { loadDemo } from "../demo";

const p0 = loadDemo().preset;
const valid = (p: unknown) => expect(loadPreset(p).ok, JSON.stringify(loadPreset(p))).toBe(true);
const ids = (p: typeof p0) => p.layers.map((l) => l.id);

describe("preset actions", () => {
  it("never mutate their input", () => {
    const frozen = structuredClone(p0);
    A.setLayerBox(p0, "layer_title", { x: 1, y: 2, width: 3, height: 4 });
    expect(p0).toEqual(frozen);
  });

  it("setLayerBox rounds to whole pixels and keeps size ≥ 1, may pass the edge", () => {
    const p = A.setLayerBox(p0, "layer_title", { x: -10.4, y: 1200.6, width: 0.2, height: 33.5 });
    expect(p.layers.find((l) => l.id === "layer_title")!.box).toEqual({ x: -10, y: 1201, width: 1, height: 34 });
    valid(p);
  });

  it("reorders layers (up = toward the front)", () => {
    expect(ids(A.reorderLayer(p0, "layer_backdrop", "up")).slice(0, 2)).toEqual(["layer_product", "layer_backdrop"]);
    expect(ids(A.reorderLayer(p0, "layer_backdrop", "front")).at(-1)).toBe("layer_backdrop");
    expect(ids(A.reorderLayer(p0, "layer_tagline", "back"))[0]).toBe("layer_tagline");
    expect(ids(A.reorderLayer(p0, "layer_tagline", "up"))).toEqual(ids(p0)); // already in front
  });

  it("addLayer creates the layer and a new input, wired together", () => {
    const { preset, layerId } = A.addLayer(p0, "text", { id: "layer_new", name: "Price" });
    const layer = preset.layers.at(-1)!;
    expect(layer.id).toBe(layerId);
    expect(contentOf(layer)).toEqual({ type: "input", key: "price" });
    expect(preset.inputs.at(-1)).toEqual({ key: "price", type: "text", name: "Price", required: false });
    valid(preset);
    const again = A.addLayer(preset, "text", { name: "Price" }).preset;
    expect(again.inputs.at(-1)!.key).toBe("price_2");
  });

  it("removeLayer keeps its input; removeInput is blocked while a layer shows it", () => {
    expect(() => A.removeInput(p0, "title")).toThrow(/shown by Title/);
    const p = A.removeLayer(p0, "layer_title");
    expect(p.inputs.some((i) => i.key === "title")).toBe(true);
    expect(A.removeInput(p, "title").inputs.some((i) => i.key === "title")).toBe(false);
  });

  it("duplicateLayer puts a copy just in front, offset", () => {
    const { preset } = A.duplicateLayer(p0, "layer_title", "layer_copy");
    const i = ids(preset).indexOf("layer_copy");
    expect(ids(preset)[i - 1]).toBe("layer_title");
    expect(preset.layers[i]!.box.x).toBe(p0.layers.find((l) => l.id === "layer_title")!.box.x + 20);
    valid(preset);
  });

  it("setLayerStyle works for any type and refuses a style its schema rejects", () => {
    const p = A.setLayerStyle(p0, "layer_product", { objectFit: "cover" });
    expect(p.layers.find((l) => l.id === "layer_product")!.style).toMatchObject({ objectFit: "cover" });
    expect(() => A.setLayerStyle(p0, "layer_product", { objectFit: "stretch" })).toThrow(/Invalid image style/);
    expect(() => A.setLayerStyle(p0, "layer_title", { color: "red" })).toThrow(/Invalid text style/);
  });

  it("setTextStyle keeps the font pair valid and min ≤ size", () => {
    const p = A.setTextStyle(p0, "layer_title", { fontFamily: "Inter" }); // Fraunces 700 → Inter 700
    const t = p.layers.find((l) => l.id === "layer_title")!;
    expect(t.type === "text" && [t.style.fontFamily, t.style.fontWeight]).toEqual(["Inter", 700]);
    const small = A.setTextStyle(p0, "layer_title", { fontSize: 40 }); // min 58 follows down
    const s = small.layers.find((l) => l.id === "layer_title")!;
    expect(s.type === "text" && s.style.minFontSize).toBe(40);
    expect(() => A.setTextStyle(p0, "layer_title", { minFontSize: 200 })).toThrow(ActionErrorLike);
    expect(() => A.setTextStyle(p0, "layer_title", { fontFamily: "Comic Sans" })).toThrow(/not in this preset/);
    expect(() => A.setTextStyle(p0, "layer_product", { fontSize: 3 })).toThrow(/Not a text layer/);
  });

  it("setLayerContent only binds inputs of the matching type", () => {
    expect(() => A.setLayerContent(p0, "layer_title", { type: "input", key: "product" })).toThrow(/can't show/);
    const p = A.setLayerContent(p0, "layer_title", { type: "fixed", value: "Hello" });
    valid(p);
  });

  it("setLayerProps validates opacity", () => {
    expect(() => A.setLayerProps(p0, "layer_title", { opacity: 2 })).toThrow();
    valid(A.setLayerProps(p0, "layer_title", { opacity: 0.5, blendMode: "multiply", visible: false, name: "Headline" }));
  });

  it("inputs: reorder, update (key fixed), artboard bounds", () => {
    expect(A.reorderInput(p0, "title", "up").inputs.map((i) => i.key)).toEqual(["backdrop", "title", "product", "tagline"]);
    expect(A.updateInput(p0, "title", { name: "Headline", required: false }).inputs[2]).toMatchObject({ key: "title", name: "Headline" });
    expect(() => A.setArtboard(p0, { width: 0 })).toThrow();
    valid(A.setArtboard(p0, { width: 1080, height: 1920 }));
  });
});

const ActionErrorLike = A.ActionError;

describe("rect layer (dry run: a type with no input)", () => {
  it("adds without creating an input, styles through the generic action, and validates", () => {
    const { preset, layerId } = A.addLayer(p0, "rect", { id: "layer_rect" });
    expect(preset.inputs).toEqual(p0.inputs);
    const p = A.setLayerStyle(preset, layerId, { fill: "#112233", radius: 24 });
    valid(p);
  });
});
