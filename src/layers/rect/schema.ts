import { z } from "zod";
import { HexColor, layerBaseShape } from "../../core/schema/common";

export const RectStyle = z.object({ fill: HexColor, radius: z.number().min(0) }).strict();
export type RectStyle = z.infer<typeof RectStyle>;

/** A filled shape: shows no input (no `content`). */
export const RectLayer = z.object({ ...layerBaseShape, type: z.literal("rect"), style: RectStyle }).strict();
export type RectLayer = z.infer<typeof RectLayer>;
