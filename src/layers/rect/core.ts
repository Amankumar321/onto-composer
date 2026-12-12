import type { BasePlan, LayerTypeDef } from "../../core/registry/layerType";
import { hexToRgb } from "../../core/render/textMeasurer";
import { RectLayer } from "./schema";

export interface RectPlan extends BasePlan {
  type: "rect";
  radius: number;
}

export const rectLayerType: LayerTypeDef<RectLayer, RectPlan> = {
  type: "rect",
  schema: RectLayer,
  accepts: null,
  assets: () => [],
  create: ({ id, name, preset }) => ({
    id, name, type: "rect", visible: true, opacity: 1, blendMode: "normal",
    box: { x: preset.artboard.width * 0.1, y: preset.artboard.height * 0.1, width: preset.artboard.width * 0.3, height: preset.artboard.height * 0.2 },
    style: { fill: "#C8553D", radius: 0 },
  }),
  layout: (layer) => ({
    plan: { layerId: layer.id, type: "rect", box: layer.box, radius: Math.min(layer.style.radius, layer.box.width / 2, layer.box.height / 2) },
    issues: [],
  }),
  paint(layer, plan, { ck, canvas }) {
    const paint = new ck.Paint();
    const [r, g, b] = hexToRgb(layer.style.fill);
    paint.setColor(ck.Color(r, g, b, 1));
    paint.setAntiAlias(true);
    const { x, y, width, height } = plan.box;
    canvas.drawRRect(ck.RRectXY(ck.XYWHRect(x, y, width, height), plan.radius, plan.radius), paint);
    paint.delete();
  },
};
