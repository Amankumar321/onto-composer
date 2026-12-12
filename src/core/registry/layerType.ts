// The contract every layer type implements. A new layer type = one folder + one registry line.
import type { Canvas, CanvasKit, Image as SkImage, TypefaceFontProvider } from "canvaskit-wasm";
import type { ZodType } from "zod";
import type { AssetRef, Box, InputType, Value } from "../schema/common";
import type { IssueDraft } from "../render/issues";
import type { TextMeasurer } from "../render/textMeasurer";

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
  /** Dumb: draws exactly what the plan says, inside the layer's saveLayer. */
  paint(layer: L, plan: P, ctx: PaintCtx): void;
}
