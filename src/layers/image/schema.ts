import { z } from "zod";
import { Content, layerBaseShape } from "../../core/schema/common";

export const ImageStyle = z
  .object({
    objectFit: z.enum(["contain", "cover"]), // no "fill": it distorts the product
    objectPosition: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).strict(), // CSS % semantics
    trim: z.boolean(), // crop transparent edges first (not implemented yet → must be false)
  })
  .strict();
export type ImageStyle = z.infer<typeof ImageStyle>;

export const ImageLayer = z
  .object({ ...layerBaseShape, type: z.literal("image"), content: Content, style: ImageStyle })
  .strict();
export type ImageLayer = z.infer<typeof ImageLayer>;
