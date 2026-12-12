import { beforeAll, describe, expect, it } from "vitest";
import { canShip } from "../../src/core/render/issues";
import { Renderer } from "../../src/core/render/render";
import type { InputSet, Preset } from "../../src/core/schema/preset";
import type { TextPlan } from "../../src/layers/text/core";
import type { ImagePlan } from "../../src/layers/image/core";
import { inputSet, makeFixture, type Fixture } from "../fixtures/preset";
import { loadCk } from "../helpers";

let fx: Fixture;
let renderer: Renderer;
beforeAll(async () => {
  const ck = await loadCk();
  fx = makeFixture(ck);
  renderer = new Renderer(ck, fx.store);
});

const render = (set: InputSet, preset: Preset = fx.preset) => renderer.render(preset, set);
const planOf = <P>(r: Awaited<ReturnType<typeof render>>, id: string) => r.plan.layers.find((l) => l.layerId === id)!.plan as P;
const codes = (r: Awaited<ReturnType<typeof render>>) => r.issues.map((i) => i.code);

describe("text fit", () => {
  it("keeps the full size when the text fits", async () => {
    const r = await render(inputSet("short", { product: { asset: fx.assets.tall }, title: "Sale" }));
    const p = planOf<TextPlan>(r, "layer_title");
    expect(p.fontSize).toBe(56);
    expect(p.shrunk).toBe(false);
    expect(canShip(r)).toBe(true);
  });

  it("shrinks a long title 1px at a time until it fits", async () => {
    const r = await render(inputSet("long", { product: { asset: fx.assets.tall }, title: "Summer Sale on every single sneaker" }));
    const p = planOf<TextPlan>(r, "layer_title");
    expect(p.shrunk).toBe(true);
    expect(p.fontSize).toBeLessThan(56);
    expect(p.fontSize).toBeGreaterThanOrEqual(34);
    expect(p.textHeight).toBeLessThanOrEqual(200);
    expect(canShip(r)).toBe(true);
  });

  it("reports text_overflow below the minimum size and never ships", async () => {
    const title = "An extraordinarily long promotional headline that keeps going far beyond what any box could hold";
    const r = await render(inputSet("overflow", { product: { asset: fx.assets.tall }, title }));
    const p = planOf<TextPlan>(r, "layer_title");
    expect(p.overflow).toBe(true);
    expect(p.fontSize).toBe(34);
    expect(codes(r)).toContain("text_overflow");
    expect(canShip(r)).toBe(false);
  });

  it("shrinks when one word is wider than the box", async () => {
    const r = await render(inputSet("word", { product: { asset: fx.assets.tall }, title: "Supercalifragilistic" }));
    const p = planOf<TextPlan>(r, "layer_title");
    expect(p.fontSize).toBeLessThan(56);
  });

  it("never splits a word across lines: shrinks until the word fits (regression)", async () => {
    // At 56px "Supercalifragilistic" is wider than the 240px box; Skia would split it.
    const r = await render(inputSet("split", { product: { asset: fx.assets.tall }, title: "Wooden Supercalifragilistic" }));
    const p = planOf<TextPlan>(r, "layer_title");
    expect(p.overflow).toBe(true); // 20 letters can't fit 240px even at 34px → error, not a silent split
    // …and even in that error state the word is not split: it is laid out whole and clipped at the box edge.
    expect(p.layoutWidth).toBeGreaterThan(p.box.width);
    expect(p.lineCount).toBe(2); // "Wooden" / "Supercalifragilistic"
  });

  it("wraps accented / multi-byte text without false 'split word' reports", async () => {
    const r = await render(inputSet("accents", { product: { asset: fx.assets.tall }, title: "Crème brûlée façade" }));
    const p = planOf<TextPlan>(r, "layer_title");
    expect(p.overflow).toBe(false);
    expect(p.lineCount).toBeGreaterThan(1);
  });

  it("cleans text: NFC, line endings, outer whitespace", async () => {
    const r = await render(inputSet("clean", { product: { asset: fx.assets.tall }, title: "  Café\r\nNew  " }));
    expect(planOf<TextPlan>(r, "layer_title").text).toBe("Café\nNew");
  });

  it("reports missing glyphs (emoji not in the font)", async () => {
    const r = await render(inputSet("emoji", { product: { asset: fx.assets.tall }, title: "Sale 🦄" }));
    expect(codes(r)).toContain("missing_glyphs");
    expect(canShip(r)).toBe(false);
  });

  it("aligns vertically inside the box", async () => {
    const r = await render(inputSet("valign", { product: { asset: fx.assets.tall }, title: "Sale", tagline: "Hi" }));
    const p = planOf<TextPlan>(r, "layer_tagline");
    expect(p.offsetY).toBeCloseTo(80 - p.textHeight, 5); // bottom
  });
});

describe("image fit", () => {
  it("contain: whole image visible, placed by objectPosition (bottom-center)", async () => {
    const r = await render(inputSet("tall", { product: { asset: fx.assets.tall }, title: "Sale" }));
    const p = planOf<ImagePlan>(r, "layer_product");
    // 200×500 into 220×420 → scale 0.84 → 168×420, centered horizontally, bottom aligned
    expect(p.scale).toBeCloseTo(0.84, 5);
    expect(p.dest.width).toBeCloseTo(168, 5);
    expect(p.dest.x).toBeCloseTo(290 + (220 - 168) / 2, 5);
    expect(p.dest.y + p.dest.height).toBeCloseTo(60 + 420, 5);
    expect(p.clip).toBe(false);
  });

  it("contain: a wide image in a tall box", async () => {
    const r = await render(inputSet("wide", { product: { asset: fx.assets.wide }, title: "Sale" }));
    const p = planOf<ImagePlan>(r, "layer_product");
    expect(p.dest.width).toBeCloseTo(220, 5);
    expect(p.dest.height).toBeCloseTo(88, 5);
  });

  it("cover: fills the box and clips", async () => {
    const r = await render(inputSet("bg", { product: { asset: fx.assets.tall }, title: "Sale", backdrop: { asset: fx.assets.backdrop } }));
    const p = planOf<ImagePlan>(r, "layer_backdrop");
    expect(p.dest.width).toBeCloseTo(540, 5);
    expect(p.clip).toBe(true);
  });

  it("warns (but ships) when an image is upscaled", async () => {
    const r = await render(inputSet("small", { product: { asset: fx.assets.small }, title: "Sale" }));
    expect(codes(r)).toEqual(["image_upscaled"]);
    expect(r.issues[0]!.severity).toBe("warning");
    expect(canShip(r)).toBe(true);
  });
});

describe("missing values and bad inputs", () => {
  it("required + missing → missing_input error", async () => {
    const r = await render(inputSet("noproduct", { title: "Sale" }));
    expect(r.issues).toMatchObject([{ code: "missing_input", inputKey: "product", layerId: "layer_product" }]);
    expect(canShip(r)).toBe(false);
  });

  it("required + empty text counts as missing", async () => {
    const r = await render(inputSet("emptytitle", { product: { asset: fx.assets.tall }, title: "   " }));
    expect(codes(r)).toEqual(["missing_input"]);
  });

  it("optional + missing → layer skipped, no issue", async () => {
    const r = await render(inputSet("notagline", { product: { asset: fx.assets.tall }, title: "Sale" }));
    expect(r.issues).toEqual([]);
    expect(r.plan.layers.find((l) => l.layerId === "layer_tagline")!.status).toBe("skipped");
  });

  it("unused values are fine", async () => {
    const r = await render(inputSet("extra", { product: { asset: fx.assets.tall }, title: "Sale", color: "red" }));
    expect(r.issues).toEqual([]);
  });

  it("wrong value type → wrong_input_type", async () => {
    const r = await render(inputSet("wrongtype", { product: "shoe.png", title: "Sale" }));
    expect(codes(r)).toEqual(["wrong_input_type"]);
  });

  it("file not in the store → asset_missing; undecodable → asset_unreadable", async () => {
    const missing = await render(inputSet("missing", { product: { asset: `sha256:${"0".repeat(64)}` }, title: "Sale" }));
    expect(codes(missing)).toEqual(["asset_missing"]);
    const broken = await render(inputSet("broken", { product: { asset: fx.assets.broken }, title: "Sale" }));
    expect(codes(broken)).toEqual(["asset_unreadable"]);
  });

  it("hidden layers are not drawn and raise nothing", async () => {
    const preset = { ...fx.preset, layers: fx.preset.layers.map((l) => (l.id === "layer_product" ? { ...l, visible: false } : l)) };
    const r = await render(inputSet("hidden", { title: "Sale" }), preset);
    expect(r.issues).toEqual([]);
  });

  it("a font pair not in the preset → missing_font", async () => {
    const preset = {
      ...fx.preset,
      layers: fx.preset.layers.map((l) => (l.type === "text" && l.id === "layer_title" ? { ...l, style: { ...l.style, fontWeight: 900 } } : l)),
    };
    const r = await render(inputSet("font", { product: { asset: fx.assets.tall }, title: "Sale" }), preset);
    expect(codes(r)).toEqual(["missing_font"]);
  });

  it("issues come in layer order (back → front)", async () => {
    const r = await render(inputSet("many", { product: { asset: fx.assets.small }, title: "Sale 🦄" }));
    expect(r.issues.map((i) => i.layerId)).toEqual(["layer_product", "layer_title"]);
  });
});
