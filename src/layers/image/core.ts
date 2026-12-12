// Image layer: contain (whole image visible) or cover (box filled, overflow cropped), placed by objectPosition.
import type { BasePlan, LayerTypeDef } from "../../core/registry/layerType";
import type { IssueDraft } from "../../core/render/issues";
import { isAssetValue, type AssetRef } from "../../core/schema/common";
import { ImageLayer } from "./schema";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImagePlan extends BasePlan {
  type: "image";
  asset: AssetRef;
  /** Where the whole image lands, in artboard px (may extend past the box for cover). */
  dest: Rect;
  scale: number;
  /** cover → clip to the box. */
  clip: boolean;
}

export function fitImage(
  img: { width: number; height: number },
  box: Rect,
  fit: "contain" | "cover",
  pos: { x: number; y: number },
): { dest: Rect; scale: number } {
  const sx = box.width / img.width;
  const sy = box.height / img.height;
  const scale = fit === "contain" ? Math.min(sx, sy) : Math.max(sx, sy);
  const width = img.width * scale;
  const height = img.height * scale;
  return {
    scale,
    dest: { x: box.x + (box.width - width) * pos.x, y: box.y + (box.height - height) * pos.y, width, height },
  };
}

export const imageLayerType: LayerTypeDef<ImageLayer, ImagePlan> = {
  type: "image",
  schema: ImageLayer,
  accepts: "image",

  create({ id, name, preset }) {
    const { width: W, height: H } = preset.artboard;
    return {
      id, name, type: "image", visible: true, opacity: 1, blendMode: "normal",
      box: { x: W * 0.25, y: H * 0.25, width: W * 0.5, height: H * 0.5 },
      style: { objectFit: "contain", objectPosition: { x: 0.5, y: 0.5 }, trim: false },
    };
  },

  assets: (_layer, value) => (value && isAssetValue(value) ? [value.asset] : []),

  layout(layer, value, ctx) {
    const issues: IssueDraft[] = [];
    if (!value || !isAssetValue(value)) throw new Error("image layer laid out without an image value"); // pipeline guards this
    const info = ctx.imageInfo(value.asset);
    if (!info) throw new Error(`image ${value.asset} not loaded`); // pipeline guards this
    const { dest, scale } = fitImage(info, layer.box, layer.style.objectFit, layer.style.objectPosition);
    if (scale > 1) {
      issues.push({
        code: "image_upscaled",
        message: `Image is ${info.width}×${info.height}, shown at ${Math.round(scale * 100)}% — it may look soft`,
      });
    }
    return {
      plan: { layerId: layer.id, type: "image", box: layer.box, asset: value.asset, dest, scale, clip: layer.style.objectFit === "cover" },
      issues,
    };
  },

  paint(_layer, plan, { ck, canvas, image }) {
    const img = image(plan.asset);
    if (!img) return;
    const { box, dest } = plan;
    if (plan.clip) {
      canvas.save();
      canvas.clipRect(ck.XYWHRect(box.x, box.y, box.width, box.height), ck.ClipOp.Intersect, true);
    }
    // Sampling set explicitly (never left to defaults): linear filter, no mipmaps.
    canvas.drawImageRectOptions(
      img,
      ck.XYWHRect(0, 0, img.width(), img.height()),
      ck.XYWHRect(dest.x, dest.y, dest.width, dest.height),
      ck.FilterMode.Linear,
      ck.MipmapMode.None,
      null,
    );
    if (plan.clip) canvas.restore();
  },
};
