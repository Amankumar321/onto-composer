// Text layer: wrap at words → shrink 1px at a time down to minFontSize → still too big = text_overflow.
import type { LayerTypeDef, BasePlan } from "../../core/registry/layerType";
import type { IssueDraft } from "../../core/render/issues";
import { buildParagraph } from "../../core/render/textMeasurer";
import { TextLayer } from "./schema";

export interface TextPlan extends BasePlan {
  type: "text";
  text: string;
  fontSize: number; // the size actually used
  shrunk: boolean;
  overflow: boolean; // true → drawn at minFontSize, clipped to the box
  lineCount: number;
  textHeight: number;
  offsetY: number; // from box top, per verticalAlign
}

/** Same cleaning everywhere: NFC, one kind of line break, no outer whitespace. */
export function cleanText(s: string): string {
  return s.normalize("NFC").replace(/\r\n?/g, "\n").trim();
}

export const textLayerType: LayerTypeDef<TextLayer, TextPlan> = {
  type: "text",
  schema: TextLayer,
  accepts: "text",

  assets: () => [], // fonts are collected by the pipeline from preset.fonts

  layout(layer, value, ctx) {
    const { box, style } = layer;
    const text = typeof value === "string" ? cleanText(value) : "";
    const issues: IssueDraft[] = [];

    const missing = ctx.missingGlyphs(text, style.fontFamily, style.fontWeight);
    if (missing.length > 0) {
      issues.push({
        code: "missing_glyphs",
        message: `Font ${style.fontFamily} ${style.fontWeight} has no glyph for ${missing.map((c) => `"${c}"`).join(", ")}`,
      });
    }

    // Linear on purpose: simple, and the first fitting size is the largest one.
    let fontSize = style.fontSize + 1;
    let m;
    let fits = false;
    do {
      fontSize--;
      m = ctx.measurer.measure(text, style, fontSize, box.width);
      fits = !m.brokeWord && m.longestWord <= box.width && m.height <= box.height;
    } while (!fits && fontSize > style.minFontSize);
    if (!fits) {
      issues.push({
        code: "text_overflow",
        message: `Text doesn't fit in ${box.width}×${box.height} even at the minimum ${style.minFontSize}px`,
      });
    }

    const free = box.height - m.height;
    const offsetY = style.verticalAlign === "top" ? 0 : style.verticalAlign === "middle" ? free / 2 : free;

    return {
      plan: {
        layerId: layer.id,
        type: "text",
        box,
        text,
        fontSize,
        shrunk: fontSize < style.fontSize,
        overflow: !fits,
        lineCount: m.lineCount,
        textHeight: m.height,
        offsetY: fits ? offsetY : 0,
      },
      issues,
    };
  },

  paint(layer, plan, { ck, canvas, fonts }) {
    const { box } = plan;
    const para = buildParagraph(ck, fonts, plan.text, layer.style, plan.fontSize, box.width);
    try {
      if (plan.overflow) {
        canvas.save();
        canvas.clipRect(ck.XYWHRect(box.x, box.y, box.width, box.height), ck.ClipOp.Intersect, true);
      }
      canvas.drawParagraph(para, box.x, box.y + plan.offsetY);
      if (plan.overflow) canvas.restore();
    } finally {
      para.delete();
    }
  },
};
