// The seam between text fitting and the engine. Fitting logic never talks to Skia directly.
import type { CanvasKit, Paragraph, TypefaceFontProvider } from "canvaskit-wasm";
import type { TextStyle } from "../../layers/text/schema";

export interface TextMeasure {
  /** Total height of the laid-out text block. */
  height: number;
  lineCount: number;
  /** Width of the widest unbreakable word. */
  longestWord: number;
}

export interface TextMeasurer {
  measure(text: string, style: TextStyle, fontSize: number, width: number): TextMeasure;
}

const ALIGN = { left: "Left", center: "Center", right: "Right" } as const;

/** Builds the paragraph exactly the same way for measuring and for painting. Caller must delete(). */
export function buildParagraph(
  ck: CanvasKit,
  fonts: TypefaceFontProvider,
  text: string,
  style: TextStyle,
  fontSize: number,
  width: number,
): Paragraph {
  const [r, g, b] = hexToRgb(style.color);
  const fontStyle = { weight: { value: style.fontWeight } };
  const paraStyle = new ck.ParagraphStyle({
    textAlign: ck.TextAlign[ALIGN[style.textAlign]],
    textStyle: {
      color: ck.Color(r, g, b, 1),
      fontFamilies: [style.fontFamily],
      fontSize,
      letterSpacing: style.letterSpacing * fontSize,
      fontStyle,
    },
    // Forced strut: every line is exactly lineHeight × fontSize, whatever the glyphs.
    strutStyle: {
      strutEnabled: true,
      forceStrutHeight: true,
      fontFamilies: [style.fontFamily],
      fontStyle,
      fontSize,
      heightMultiplier: style.lineHeight,
      halfLeading: true,
    },
  });
  const builder = ck.ParagraphBuilder.MakeFromFontProvider(paraStyle, fonts);
  try {
    builder.addText(text);
    const para = builder.build();
    para.layout(width);
    return para;
  } finally {
    builder.delete();
  }
}

export function skiaTextMeasurer(ck: CanvasKit, fonts: TypefaceFontProvider): TextMeasurer {
  return {
    measure(text, style, fontSize, width) {
      const para = buildParagraph(ck, fonts, text, style, fontSize, width);
      try {
        return { height: para.getHeight(), lineCount: para.getLineMetrics().length, longestWord: para.getMinIntrinsicWidth() };
      } finally {
        para.delete();
      }
    },
  };
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
