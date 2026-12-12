// The one render function: Preset + InputSet → pixels + plan + issues.
// Stages: check (no IO) → load (the only IO, cached by hash) → layout (pure) → paint (dumb).
// Used by the preview, export, batch and the Node tests alike.
import type { CanvasKit, Image as SkImage, Typeface, TypefaceFontProvider } from "canvaskit-wasm";
import { inputTypes } from "../registry/inputTypes";
import type { BasePlan, LayoutCtx, PaintCtx } from "../registry/layerType";
import { layerTypeOf } from "../registry/layerTypes";
import { contentOf, type AssetRef, type BlendMode, type Value } from "../schema/common";
import type { InputSet, Layer, Preset } from "../schema/preset";
import { issue, type Issue } from "./issues";
import { hexToRgb, skiaTextMeasurer } from "./textMeasurer";

export const RENDERER_VERSION = "1";
export const SKIA_VERSION = "0.42.0"; // must equal package.json (tested)

export interface AssetStore {
  get(ref: AssetRef): Promise<Uint8Array | undefined>;
}

export type LayerStatus = "drawn" | "hidden" | "skipped" | "failed";
export interface LayerResult {
  layerId: string;
  status: LayerStatus;
  plan?: BasePlan;
}
export interface RenderPlan {
  width: number;
  height: number;
  layers: LayerResult[]; // back → front, one per layer
}
export interface RenderResult {
  /** RGBA8888, unpremultiplied, sRGB, artboard size. Drawn even with errors (preview shows them); canShip gates export. */
  image: { width: number; height: number; pixels: Uint8Array };
  plan: RenderPlan;
  issues: Issue[];
  engine: { renderer: string; skia: string };
}

type Resolved = { layer: Layer; value: Value | null; status: LayerStatus };

const BLEND: Record<BlendMode, string> = {
  normal: "SrcOver", multiply: "Multiply", screen: "Screen", overlay: "Overlay", darken: "Darken", lighten: "Lighten",
  "color-dodge": "ColorDodge", "color-burn": "ColorBurn", "hard-light": "HardLight", "soft-light": "SoftLight",
  difference: "Difference", exclusion: "Exclusion", hue: "Hue", saturation: "Saturation", color: "Color", luminosity: "Luminosity",
};

/** Holds the engine and the decode caches (by content hash). One per worker / test process. */
export class Renderer {
  private images = new Map<AssetRef, SkImage | null>();
  private typefaces = new Map<AssetRef, Typeface | null>();
  private providers = new Map<string, TypefaceFontProvider>();

  constructor(
    private readonly ck: CanvasKit,
    private readonly store: AssetStore,
  ) {}

  async render(preset: Preset, inputSet: InputSet): Promise<RenderResult> {
    const issues: Issue[] = [];
    const layerIssues = new Map<string, Issue[]>();
    const add = (layerId: string, i: Issue) => {
      const list = layerIssues.get(layerId) ?? [];
      list.push(i);
      layerIssues.set(layerId, list);
    };

    // ── 1. check (sync, no IO) ─────────────────────────────
    const resolved: Resolved[] = preset.layers.map((layer) => this.check(preset, inputSet, layer, (i) => add(layer.id, i)));

    // ── 2. load (async, the only IO) ───────────────────────
    const fonts = await this.loadFonts(preset);
    for (const r of resolved) {
      if (r.status !== "drawn") continue;
      for (const ref of layerTypeOf(r.layer.type).assets(r.layer, r.value)) {
        const img = await this.loadImage(ref);
        if (img === undefined) {
          add(r.layer.id, issue("asset_missing", `File ${short(ref)} is not available`, { layerId: r.layer.id }));
          r.status = "failed";
        } else if (img === null) {
          add(r.layer.id, issue("asset_unreadable", `File ${short(ref)} could not be decoded as an image`, { layerId: r.layer.id }));
          r.status = "failed";
        }
      }
    }

    // ── 3. layout (pure: geometry + issues) ────────────────
    const layoutCtx: LayoutCtx = {
      measurer: skiaTextMeasurer(this.ck, fonts),
      imageInfo: (ref) => {
        const img = this.images.get(ref);
        return img ? { width: img.width(), height: img.height() } : undefined;
      },
      missingGlyphs: (text, family, weight) => this.missingGlyphs(preset, text, family, weight),
    };
    const results: LayerResult[] = resolved.map((r) => {
      if (r.status !== "drawn") return { layerId: r.layer.id, status: r.status };
      const def = layerTypeOf(r.layer.type);
      const out = def.layout(r.layer, r.value, layoutCtx);
      for (const d of out.issues) add(r.layer.id, issue(d.code, d.message, { layerId: r.layer.id, inputKey: d.inputKey ?? inputKeyOf(r.layer) }));
      return { layerId: r.layer.id, status: "drawn", plan: out.plan };
    });

    // ── 4. paint (dumb: follows the plan) ──────────────────
    const image = this.paint(preset, resolved, results, fonts);

    for (const layer of preset.layers) issues.push(...(layerIssues.get(layer.id) ?? []));
    return {
      image,
      plan: { width: preset.artboard.width, height: preset.artboard.height, layers: results },
      issues,
      engine: { renderer: RENDERER_VERSION, skia: SKIA_VERSION },
    };
  }

  /** Decides each layer's value, or why it isn't drawn. */
  private check(preset: Preset, set: InputSet, layer: Layer, report: (i: Issue) => void): Resolved {
    const def = layerTypeOf(layer.type);
    const at = { layerId: layer.id };
    if (!layer.visible) return { layer, value: null, status: "hidden" };

    if (layer.type === "text" && !preset.fonts.some((f) => f.family === layer.style.fontFamily && f.weight === layer.style.fontWeight)) {
      report(issue("missing_font", `Font ${layer.style.fontFamily} ${layer.style.fontWeight} is not in this preset`, at));
      return { layer, value: null, status: "failed" };
    }

    const content = contentOf(layer);
    if (def.accepts === null || !content) return { layer, value: null, status: "drawn" };

    if (content.type === "fixed") {
      if (!inputTypes[def.accepts].accepts(content.value)) {
        report(issue("wrong_input_type", `Fixed value is not a ${def.accepts}`, at));
        return { layer, value: null, status: "failed" };
      }
      return { layer, value: content.value, status: "drawn" };
    }

    const key = content.key;
    const input = preset.inputs.find((i) => i.key === key);
    if (!input) {
      report(issue("unknown_input", `Layer shows input "${key}", which this preset doesn't have`, { ...at, inputKey: key }));
      return { layer, value: null, status: "failed" };
    }
    if (input.type !== def.accepts) {
      report(issue("wrong_input_type", `A ${layer.type} layer can't show the ${input.type} input "${key}"`, { ...at, inputKey: key }));
      return { layer, value: null, status: "failed" };
    }
    const value = set.values[key];
    const typeDef = inputTypes[input.type];
    if (value === undefined || (typeDef.accepts(value) && typeDef.isEmpty(value))) {
      if (input.required) {
        report(issue("missing_input", `Required input "${input.name || key}" has no value`, { ...at, inputKey: key }));
        return { layer, value: null, status: "failed" };
      }
      return { layer, value: null, status: "skipped" }; // optional + missing → layer skipped, no issue
    }
    if (!typeDef.accepts(value)) {
      report(issue("wrong_input_type", `Input "${input.name || key}" should be ${input.type}`, { ...at, inputKey: key }));
      return { layer, value: null, status: "failed" };
    }
    return { layer, value, status: "drawn" };
  }

  /** undefined = file not available, null = not decodable. */
  private async loadImage(ref: AssetRef): Promise<SkImage | null | undefined> {
    if (this.images.has(ref)) return this.images.get(ref);
    const bytes = await this.store.get(ref);
    if (!bytes) return undefined;
    const img = this.ck.MakeImageFromEncoded(bytes);
    this.images.set(ref, img);
    return img;
  }

  private async loadFonts(preset: Preset): Promise<TypefaceFontProvider> {
    const sig = preset.fonts.map((f) => `${f.family}|${f.weight}|${f.asset}`).join(",");
    const cached = this.providers.get(sig);
    if (cached) return cached;
    const provider = this.ck.TypefaceFontProvider.Make();
    for (const f of preset.fonts) {
      const bytes = await this.store.get(f.asset);
      if (!bytes) continue; // text layers using it will fail the glyph check below
      provider.registerFont(toArrayBuffer(bytes), f.family);
      if (!this.typefaces.has(f.asset)) this.typefaces.set(f.asset, this.ck.Typeface.MakeTypefaceFromData(toArrayBuffer(bytes)));
    }
    this.providers.set(sig, provider);
    return provider;
  }

  private missingGlyphs(preset: Preset, text: string, family: string, weight: number): string[] {
    const font = preset.fonts.find((f) => f.family === family && f.weight === weight);
    const face = font && this.typefaces.get(font.asset);
    const chars = [...new Set(Array.from(text))].filter((c) => !/\s|\p{Cc}/u.test(c));
    if (!face) return chars;
    const skFont = new this.ck.Font(face, 16);
    try {
      return chars.filter((c) => Array.from(skFont.getGlyphIDs(c)).some((id) => id === 0));
    } finally {
      skFont.delete();
    }
  }

  private paint(preset: Preset, resolved: Resolved[], results: LayerResult[], fonts: TypefaceFontProvider) {
    const { ck } = this;
    const { width, height, background } = preset.artboard;
    const surface = ck.MakeSurface(width, height);
    if (!surface) throw new Error("skia: could not create surface");
    try {
      const canvas = surface.getCanvas();
      if (background) {
        const [r, g, b] = hexToRgb(background);
        canvas.clear(ck.Color(r, g, b, 1));
      } else canvas.clear(ck.TRANSPARENT);

      const ctx: PaintCtx = { ck, canvas, fonts, image: (ref) => this.images.get(ref) ?? undefined };
      resolved.forEach((r, i) => {
        const res = results[i];
        if (!res || res.status !== "drawn" || !res.plan) return;
        // visible/opacity/blendMode applied once, here, for every layer type.
        const p = new ck.Paint();
        p.setAlphaf(r.layer.opacity);
        p.setBlendMode((ck.BlendMode as unknown as Record<string, typeof ck.BlendMode.SrcOver>)[BLEND[r.layer.blendMode]]!);
        canvas.saveLayer(p);
        p.delete();
        layerTypeOf(r.layer.type).paint(r.layer, res.plan, ctx);
        canvas.restore();
      });

      const snap = surface.makeImageSnapshot();
      try {
        const pixels = snap.readPixels(0, 0, {
          width,
          height,
          colorType: ck.ColorType.RGBA_8888,
          alphaType: ck.AlphaType.Unpremul,
          colorSpace: ck.ColorSpace.SRGB,
        });
        if (!pixels) throw new Error("skia: readPixels failed");
        return { width, height, pixels: new Uint8Array(pixels as Uint8Array) };
      } finally {
        snap.delete();
      }
    } finally {
      surface.delete();
    }
  }

  dispose() {
    for (const img of this.images.values()) img?.delete();
    for (const t of this.typefaces.values()) t?.delete();
    for (const p of this.providers.values()) p.delete();
    this.images.clear();
    this.typefaces.clear();
    this.providers.clear();
  }
}

function inputKeyOf(layer: Layer): string | undefined {
  const c = contentOf(layer);
  return c?.type === "input" ? c.key : undefined;
}
function short(ref: AssetRef) {
  return ref.slice(0, 15) + "…";
}
function toArrayBuffer(b: Uint8Array): ArrayBuffer {
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}
