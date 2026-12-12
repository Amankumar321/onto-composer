// Core layer registry (React-free). Adding a layer type = one folder under src/layers + one line here.
import { imageLayerType } from "../../layers/image/core";
import { rectLayerType } from "../../layers/rect/core";
import { textLayerType } from "../../layers/text/core";
import type { BasePlan, LayerTypeDef } from "./layerType";

export const layerTypes = {
  text: textLayerType,
  image: imageLayerType,
  rect: rectLayerType,
} as const;

export type LayerTypeName = keyof typeof layerTypes;

export type AnyLayerTypeDef = LayerTypeDef<any, BasePlan>;

export function layerTypeOf(type: string): AnyLayerTypeDef {
  const def = (layerTypes as Record<string, AnyLayerTypeDef>)[type];
  if (!def) throw new Error(`unknown layer type "${type}"`);
  return def;
}
