// The contract every layer type implements. A new layer type = one folder + one registry line.
import type { Canvas, CanvasKit, Image as SkImage, TypefaceFontProvider } from "canvaskit-wasm";
import type { ZodType } from "zod";
import type { AssetRef, Box, InputType, Value } from "../schema/common";
import type { IssueDraft } from "../render/issues";
import type { TextMeasurer } from "../render/textMeasurer";
import type { Preset } from "../schema/preset";

type StyleOf<L> = L extends { style: infer S } ? S : never;

export interface LoadedImageInfo {
  width: number;
  height: number;
}

export interface LayoutCtx {
  measurer: TextMeasurer;
  imageInfo(ref: AssetRef): LoadedImageInfo | undefined;
  /** Characters of `text` the font (family + weight) has no glyph for. */
  missingGlyphs(text: string, family: string, weight: number): string[];
}

export interface PaintCtx {
  ck: CanvasKit;
  canvas: Canvas;
  image(ref: AssetRef): SkImage | undefined;
  fonts: TypefaceFontProvider;
}

/** Common fields every layer plan carries. */
export interface BasePlan {
  layerId: string;
  type: string;
  box: Box;
}

export interface LayerTypeDef<L extends { type: string; box: Box }, P extends BasePlan> {
  type: L["type"];
  schema: ZodType<L>;
  /** Which input type this layer can show, or null if it shows none (e.g. a future rect). */
  accepts: InputType | null;
  /** Asset files this layer needs for a given value (fonts are collected by the pipeline). */
  assets(layer: L, value: Value | null): AssetRef[];
  /** Pure: exact geometry + issues. `value` is null when the layer has no content. */
  layout(layer: L, value: Value | null, ctx: LayoutCtx): { plan: P; issues: IssueDraft[] };
  /** A new layer of this type with sensible defaults (no content: addLayer wires it to a new input). */
  create(args: { id: string; name: string; preset: Preset }): Omit<L, "content">;
  /** Optional style rules for edits: merge a patch into the style, fixing or refusing it (throw ActionError).
   *  Without it, the patch is merged as-is. Either way the result must pass `schema`. */
  patchStyle?(style: StyleOf<L>, patch: Partial<StyleOf<L>>, preset: Preset): StyleOf<L>;
  /** Dumb: draws exactly what the plan says, inside the layer's saveLayer. */
  paint(layer: L, plan: P, ctx: PaintCtx): void;
}
