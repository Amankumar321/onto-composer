// The Preset: a design with blanks. Layer union is built from the layer registry.
import { z } from "zod";
import { ImageLayer } from "../../layers/image/schema";
import { RectLayer } from "../../layers/rect/schema";
import { TextLayer } from "../../layers/text/schema";
import { AssetRef, HexColor, InputType, Key, Value } from "./common";

export const SCHEMA_VERSION = 1;

export const PresetInput = z
  .object({ key: Key, type: InputType, name: z.string(), required: z.boolean(), placeholder: Value.optional() })
  .strict();
export type PresetInput = z.infer<typeof PresetInput>;

export const Font = z.object({ family: z.string().min(1), weight: z.number().int(), asset: AssetRef }).strict();
export type Font = z.infer<typeof Font>;

// One line per layer type (mirrors core/registry/layerTypes.ts).
export const Layer = z.discriminatedUnion("type", [TextLayer, ImageLayer, RectLayer]);
export type Layer = z.infer<typeof Layer>;

export const Artboard = z
  .object({ width: z.number().int().min(1).max(8192), height: z.number().int().min(1).max(8192), background: HexColor.nullable() })
  .strict();

export const Preset = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    id: z.string().min(1),
    name: z.string(),
    artboard: Artboard,
    inputs: z.array(PresetInput),
    fonts: z.array(Font),
    layers: z.array(Layer), // back → front
  })
  .strict()
  .superRefine((p, ctx) => {
    const keys = new Set<string>();
    p.inputs.forEach((inp, i) => {
      if (keys.has(inp.key)) ctx.addIssue({ code: "custom", message: `duplicate input key "${inp.key}"`, path: ["inputs", i, "key"] });
      keys.add(inp.key);
    });
    const ids = new Set<string>();
    p.layers.forEach((l, i) => {
      if (ids.has(l.id)) ctx.addIssue({ code: "custom", message: `duplicate layer id "${l.id}"`, path: ["layers", i, "id"] });
      ids.add(l.id);
    });
  });
export type Preset = z.infer<typeof Preset>;

/** One product's content: fills a preset's inputs. One CSV row = one InputSet. */
export const InputSet = z
  .object({ id: z.string().min(1), name: z.string(), values: z.record(z.string(), Value) })
  .strict();
export type InputSet = z.infer<typeof InputSet>;
