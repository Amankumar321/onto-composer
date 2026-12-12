import { z } from "zod";
import { Content, HexColor, layerBaseShape } from "../../core/schema/common";

export const TextStyle = z
  .object({
    fontFamily: z.string().min(1),
    fontWeight: z.number().int().min(1).max(1000),
    fontSize: z.number().int().min(1), // px
    minFontSize: z.number().int().min(1), // px; shrink stops here
    color: HexColor,
    textAlign: z.enum(["left", "center", "right"]),
    verticalAlign: z.enum(["top", "middle", "bottom"]),
    lineHeight: z.number().positive(), // × fontSize
    letterSpacing: z.number(), // em, may be negative
  })
  .strict()
  .refine((s) => s.minFontSize <= s.fontSize, { message: "minFontSize must be ≤ fontSize", path: ["minFontSize"] });
export type TextStyle = z.infer<typeof TextStyle>;

export const TextLayer = z
  .object({ ...layerBaseShape, type: z.literal("text"), content: Content, style: TextStyle })
  .strict();
export type TextLayer = z.infer<typeof TextLayer>;

/** Default min size when a text layer is created: shrink is on by default (60%). */
export const defaultMinFontSize = (fontSize: number) => Math.max(1, Math.round(fontSize * 0.6));
