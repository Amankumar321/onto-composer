// Text layer: wrap at words → shrink 1px at a time down to minFontSize → still too big = text_overflow.
import { ActionError } from "../../core/actions/actionError";
import type { LayerTypeDef, BasePlan } from "../../core/registry/layerType";
import type { IssueDraft } from "../../core/render/issues";
import { buildParagraph } from "../../core/render/textMeasurer";
import { defaultMinFontSize, TextLayer } from "./schema";

export interface TextPlan extends BasePlan {
  type: "text";
  text: string;
  fontSize: number; // the size actually used
  shrunk: boolean;
  overflow: boolean; // true → drawn at minFontSize, clipped to the box
  lineCount: number;
  textHeight: number;
  offsetY: number; // from box top, per verticalAlign
  /** Paragraph width. Equals the box width, except on overflow when one word is wider than the box:
   *  then it is the word's width, so the word is clipped at the box edge instead of split (never "Recorde / r"). */
  layoutWidth: number;
  offsetX: number; // keeps left/center/right anchored to the box when layoutWidth > box width
}

/** Same cleaning everywhere: NFC, one kind of line break, no outer whitespace. */
export function cleanText(s: string): string {
  return s.normalize("NFC").replace(/\r\n?/g, "\n").trim();
}

export const textLayerType: LayerTypeDef<TextLayer, TextPlan> = {
  type: "text",
  schema: TextLayer,
  accepts: "text",

  create({ id, name, preset }) {
    const font = preset.fonts[0];
    if (!font) throw new ActionError("This preset has no fonts");
    const { width: W, height: H } = preset.artboard;
    const fontSize = Math.max(12, Math.round(H / 14));
    return {
      id, name, type: "text", visible: true, opacity: 1, blendMode: "normal",
      box: { x: W * 0.1, y: H * 0.4, width: W * 0.8, height: fontSize * 2.6 },
      style: {
        fontFamily: font.family, fontWeight: font.weight, fontSize, minFontSize: defaultMinFontSize(fontSize), color: "#111111",
        textAlign: "left", verticalAlign: "top", lineHeight: 1.2, letterSpacing: 0,
      },
    };
  },

  patchStyle(style, patch, preset) {
    const next = { ...style, ...patch };
    // Keep the font pair valid: switching family picks the nearest weight it has.
    if (patch.fontFamily !== undefined || patch.fontWeight !== undefined) {
      const weights = preset.fonts.filter((f) => f.family === next.fontFamily).map((f) => f.weight);
      if (weights.length === 0) throw new ActionError(`Font ${next.fontFamily} is not in this preset`);
      if (!weights.includes(next.fontWeight)) {
        next.fontWeight = weights.reduce((a, b) => (Math.abs(b - next.fontWeight) < Math.abs(a - next.fontWeight) ? b : a));
      }
    }
    // The minimum follows the size down when only the size changes.
    if (patch.fontSize !== undefined && patch.minFontSize === undefined && next.minFontSize > next.fontSize) next.minFontSize = next.fontSize;
    if (next.minFontSize > next.fontSize) throw new ActionError("Min size can't be larger than the font size");
    if (next.fontSize < 1 || next.minFontSize < 1) throw new ActionError("Font size must be at least 1px");
    if (!(next.lineHeight > 0)) throw new ActionError("Line height must be above 0");
    return next;
  },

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

    // A word wider than the box (only possible on overflow): lay out wide enough for it, then clip.
    // Skia's min intrinsic width can be a little under what the word needs, so widen until nothing is split.
    let layoutWidth = box.width;
    if (!fits) {
      layoutWidth = Math.max(box.width, Math.ceil(m.longestWord));
      m = ctx.measurer.measure(text, style, fontSize, layoutWidth);
      while (m.brokeWord && layoutWidth < box.width * 4) {
        layoutWidth = Math.ceil(layoutWidth * 1.02) + 1;
        m = ctx.measurer.measure(text, style, fontSize, layoutWidth);
      }
    }
    const extra = layoutWidth - box.width;
    const offsetX = style.textAlign === "left" ? 0 : style.textAlign === "center" ? -extra / 2 : -extra;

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
        layoutWidth,
        offsetX,
      },
      issues,
    };
  },

  paint(layer, plan, { ck, canvas, fonts }) {
    const { box } = plan;
    const para = buildParagraph(ck, fonts, plan.text, layer.style, plan.fontSize, plan.layoutWidth);
    try {
      if (plan.overflow) {
        canvas.save();
        canvas.clipRect(ck.XYWHRect(box.x, box.y, box.width, box.height), ck.ClipOp.Intersect, true);
      }
      canvas.drawParagraph(para, box.x + plan.offsetX, box.y + plan.offsetY);
      if (plan.overflow) canvas.restore();
    } finally {
      para.delete();
    }
  },
};
