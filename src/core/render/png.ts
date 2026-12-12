// PNG export: encodes exactly the pixel buffer the preview shows (no re-render).
import type { CanvasKit } from "canvaskit-wasm";

export function encodePng(ck: CanvasKit, image: { width: number; height: number; pixels: Uint8Array }): Uint8Array {
  const info = {
    width: image.width,
    height: image.height,
    colorType: ck.ColorType.RGBA_8888,
    alphaType: ck.AlphaType.Unpremul,
    colorSpace: ck.ColorSpace.SRGB,
  };
  const img = ck.MakeImage(info, image.pixels, image.width * 4);
  if (!img) throw new Error("skia: could not wrap pixels");
  try {
    const png = img.encodeToBytes(ck.ImageFormat.PNG, 100);
    if (!png) throw new Error("skia: PNG encode failed");
    return new Uint8Array(png);
  } finally {
    img.delete();
  }
}
