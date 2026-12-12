// Shared building blocks of every saved document. zod is the single source: validation + TS types.
import { z } from "zod";

/** A file, named by the sha256 of its bytes: "sha256:<64 hex>". */
export type AssetRef = `sha256:${string}`;
const ASSET_REF = /^sha256:[0-9a-f]{64}$/;
export const AssetRef = z.custom<AssetRef>((v) => typeof v === "string" && ASSET_REF.test(v), "expected sha256:<64 hex chars>");

/** What a person types to name an input. Fixed after creation. */
export const Key = z.string().regex(/^[a-z][a-z0-9_]*$/, "lowercase letters, digits and _; starts with a letter");

export const InputType = z.enum(["text", "image"]);
export type InputType = z.infer<typeof InputType>;

/** A value for an input: text → string, image → { asset }. */
export const AssetValue = z.object({ asset: AssetRef }).strict();
export const Value = z.union([z.string(), AssetValue]);
export type Value = string | { asset: AssetRef };

/** Artboard pixels, top-left origin, integers. May extend past the artboard. */
export const Box = z
  .object({
    x: z.number().int(),
    y: z.number().int(),
    width: z.number().int().min(1),
    height: z.number().int().min(1),
  })
  .strict();
export type Box = z.infer<typeof Box>;

/** Where a layer's content comes from: a preset input, or a value fixed in the design. */
export const Content = z.discriminatedUnion("type", [
  z.object({ type: z.literal("input"), key: Key }).strict(),
  z.object({ type: z.literal("fixed"), value: Value }).strict(),
]);
export type Content = z.infer<typeof Content>;

/** The 16 CSS mix-blend-mode names. */
export const BLEND_MODES = [
  "normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn",
  "hard-light", "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity",
] as const;
export const BlendMode = z.enum(BLEND_MODES);
export type BlendMode = z.infer<typeof BlendMode>;

export const HexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "expected #RRGGBB");

/** Fields every layer type shares. Each layer type extends this in its own folder. */
export const layerBaseShape = {
  id: z.string().min(1),
  name: z.string(),
  box: Box,
  visible: z.boolean(),
  opacity: z.number().min(0).max(1),
  blendMode: BlendMode,
};

/** A layer's content, or null for layer types that show no input (content is optional on purpose:
 *  code outside a layer's own folder reads it only through here, so e.g. a rect layer needs no changes). */
export function contentOf(layer: object): Content | null {
  return "content" in layer ? (layer.content as Content) : null;
}

export function isAssetValue(v: Value): v is { asset: AssetRef } {
  return typeof v === "object" && v !== null && "asset" in v;
}
