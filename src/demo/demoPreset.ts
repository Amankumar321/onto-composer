// The seeded demo preset: "Vintage market", 1080×1080. Fonts are referenced by content hash (manifest.json).
import type { AssetRef } from "../core/schema/common";
import type { Preset } from "../core/schema/preset";

export type DemoManifest = Record<string, AssetRef>; // path under public/demo → sha256 ref

export function demoPreset(m: DemoManifest): Preset {
  const file = (path: string) => {
    const ref = m[path];
    if (!ref) throw new Error(`demo manifest has no ${path}`);
    return ref;
  };
  return {
    schemaVersion: 1,
    id: "preset_vintage_square",
    name: "Vintage market — square",
    artboard: { width: 1080, height: 1080, background: "#F6EFE3" },
    inputs: [
      { key: "backdrop", type: "image", name: "Backdrop", required: false, placeholder: { asset: file("backdrops/cream.png") } },
      { key: "product", type: "image", name: "Product", required: true, placeholder: { asset: file("products/teacup.png") } },
      { key: "title", type: "text", name: "Title", required: true, placeholder: "Your product name" },
      { key: "tagline", type: "text", name: "Tagline", required: false, placeholder: "One short line about it." },
    ],
    fonts: [
      { family: "Fraunces", weight: 700, asset: file("fonts/Fraunces_700Bold.ttf") },
      { family: "Inter", weight: 400, asset: file("fonts/Inter_400Regular.ttf") },
      { family: "Inter", weight: 700, asset: file("fonts/Inter_700Bold.ttf") },
    ],
    layers: [
      {
        id: "layer_backdrop", name: "Backdrop", type: "image", content: { type: "input", key: "backdrop" },
        box: { x: 0, y: 0, width: 1080, height: 1080 }, visible: true, opacity: 1, blendMode: "normal",
        style: { objectFit: "cover", objectPosition: { x: 0.5, y: 0.5 }, trim: false },
      },
      {
        id: "layer_product", name: "Product", type: "image", content: { type: "input", key: "product" },
        box: { x: 560, y: 120, width: 440, height: 840 }, visible: true, opacity: 1, blendMode: "normal",
        style: { objectFit: "contain", objectPosition: { x: 0.5, y: 1 }, trim: false },
      },
      {
        id: "layer_label", name: "Label", type: "text", content: { type: "fixed", value: "VINTAGE MARKET" },
        box: { x: 80, y: 96, width: 440, height: 40 }, visible: true, opacity: 0.7, blendMode: "multiply",
        style: {
          fontFamily: "Inter", fontWeight: 700, fontSize: 22, minFontSize: 13, color: "#7A4A2A",
          textAlign: "left", verticalAlign: "top", lineHeight: 1.2, letterSpacing: 0.2,
        },
      },
      {
        id: "layer_title", name: "Title", type: "text", content: { type: "input", key: "title" },
        box: { x: 80, y: 160, width: 440, height: 480 }, visible: true, opacity: 1, blendMode: "normal",
        style: {
          fontFamily: "Fraunces", fontWeight: 700, fontSize: 96, minFontSize: 58, color: "#2B1D14",
          textAlign: "left", verticalAlign: "top", lineHeight: 1.05, letterSpacing: -0.01,
        },
      },
      {
        id: "layer_tagline", name: "Tagline", type: "text", content: { type: "input", key: "tagline" },
        box: { x: 80, y: 820, width: 440, height: 140 }, visible: true, opacity: 1, blendMode: "normal",
        style: {
          fontFamily: "Inter", fontWeight: 400, fontSize: 34, minFontSize: 20, color: "#4A3A30",
          textAlign: "left", verticalAlign: "bottom", lineHeight: 1.3, letterSpacing: 0,
        },
      },
    ],
  };
}
