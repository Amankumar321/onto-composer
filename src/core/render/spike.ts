// Step 0 spike: proves every Skia feature the renderer will rely on, in one small scene.
// Pure: takes a loaded CanvasKit + font bytes, returns pixels. Runs in the browser worker and in Node.
import type { CanvasKit } from "canvaskit-wasm";

export const SPIKE_SIZE = { width: 400, height: 300 } as const;

export interface SpikeResult {
  pixels: Uint8Array; // RGBA8888, unpremultiplied, sRGB
  png: Uint8Array;
  missingGlyphs: boolean; // getGlyphIDs check on an emoji
}

export function renderSpike(ck: CanvasKit, fontBytes: Uint8Array): SpikeResult {
  const { width, height } = SPIKE_SIZE;
  const garbage: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(o: T | null): T => {
    if (!o) throw new Error("skia: allocation failed");
    garbage.push(o);
    return o;
  };

  try {
    // 1. An encoded image, made and decoded inside Skia (MakeImageFromEncoded).
    const src = keep(ck.MakeSurface(64, 64));
    const g = keep(
      ck.Shader.MakeLinearGradient([0, 0], [64, 64], [ck.Color(255, 120, 0), ck.Color(0, 90, 255)], null, ck.TileMode.Clamp),
    );
    const gp = keep(new ck.Paint());
    gp.setShader(g);
    src.getCanvas().drawRect(ck.XYWHRect(0, 0, 64, 64), gp);
    const srcSnap = keep(src.makeImageSnapshot());
    const encoded = srcSnap.encodeToBytes(ck.ImageFormat.PNG, 100);
    if (!encoded) throw new Error("skia: encode failed");
    const img = keep(ck.MakeImageFromEncoded(encoded));

    // 2. The scene on a CPU surface.
    const surface = keep(ck.MakeSurface(width, height));
    const canvas = surface.getCanvas();
    canvas.clear(ck.Color(245, 240, 230, 1));

    const sampling = { filter: ck.FilterMode.Linear, mipmap: ck.MipmapMode.None };
    canvas.drawImageRectOptions(img, ck.XYWHRect(0, 0, 64, 64), ck.XYWHRect(20, 20, 160, 160), sampling.filter, sampling.mipmap, null);

    // 3. One blend mode + opacity through saveLayer (how the pipeline will apply them).
    const layerPaint = keep(new ck.Paint());
    layerPaint.setBlendMode(ck.BlendMode.Multiply);
    layerPaint.setAlphaf(0.8);
    canvas.saveLayer(layerPaint);
    const red = keep(new ck.Paint());
    red.setColor(ck.Color(220, 30, 60, 1));
    red.setAntiAlias(true);
    canvas.drawCircle(150, 120, 70, red);
    canvas.restore();

    // 4. Paragraph: letterSpacing + forced strut + center align, font from bytes.
    const provider = keep(ck.TypefaceFontProvider.Make());
    provider.registerFont(fontBytes.buffer.slice(fontBytes.byteOffset, fontBytes.byteOffset + fontBytes.byteLength) as ArrayBuffer, "Inter");
    const fontSize = 28;
    const style = new ck.ParagraphStyle({
      textAlign: ck.TextAlign.Center,
      textStyle: {
        color: ck.Color(20, 20, 30, 1),
        fontFamilies: ["Inter"],
        fontSize,
        letterSpacing: 0.02 * fontSize,
        fontStyle: { weight: ck.FontWeight.Normal },
      },
      strutStyle: {
        strutEnabled: true,
        forceStrutHeight: true,
        fontFamilies: ["Inter"],
        fontSize,
        heightMultiplier: 1.2,
        halfLeading: true,
      },
    });
    const builder = keep(ck.ParagraphBuilder.MakeFromFontProvider(style, provider));
    builder.addText("Summer Sale — up to 40% off everything");
    const para = keep(builder.build());
    para.layout(200);
    canvas.drawParagraph(para, 190, 180);

    // 5. Missing-glyph detection via Font.getGlyphIDs (id 0 = no glyph).
    const face = keep(ck.Typeface.MakeTypefaceFromData(fontBytes.slice().buffer));
    const font = keep(new ck.Font(face, fontSize));
    const ids = font.getGlyphIDs("🦄");
    const missingGlyphs = Array.from(ids).some((id) => id === 0);

    // 6. Read pixels in one fixed format, and encode PNG.
    const snap = keep(surface.makeImageSnapshot());
    const pixels = snap.readPixels(0, 0, {
      width,
      height,
      colorType: ck.ColorType.RGBA_8888,
      alphaType: ck.AlphaType.Unpremul,
      colorSpace: ck.ColorSpace.SRGB,
    });
    if (!pixels) throw new Error("skia: readPixels failed");
    const png = snap.encodeToBytes(ck.ImageFormat.PNG, 100);
    if (!png) throw new Error("skia: png encode failed");

    return { pixels: new Uint8Array(pixels as Uint8Array), png: new Uint8Array(png), missingGlyphs };
  } finally {
    for (const o of garbage.reverse()) o.delete();
  }
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}
