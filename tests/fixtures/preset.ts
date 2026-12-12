// A small "sale card" preset used by the core tests. Real demo assets come later; these are synthetic.
import type { CanvasKit } from "canvaskit-wasm";
import type { AssetRef } from "../../src/core/schema/common";
import type { InputSet, Preset } from "../../src/core/schema/preset";
import { defaultMinFontSize } from "../../src/layers/text/schema";
import { fontFile, makePng, MemoryStore, productPng } from "../helpers";

export interface Fixture {
  store: MemoryStore;
  preset: Preset;
  assets: { tall: AssetRef; wide: AssetRef; small: AssetRef; backdrop: AssetRef; broken: AssetRef };
}

export function makeFixture(ck: CanvasKit): Fixture {
  const store = new MemoryStore();
  const fraunces = store.add(fontFile("Fraunces_700Bold.ttf"));
  const inter = store.add(fontFile("Inter_400Regular.ttf"));
  const assets = {
    tall: store.add(productPng(ck, 200, 500, [30, 120, 200])),
    wide: store.add(productPng(ck, 600, 240, [220, 90, 40])),
    small: store.add(productPng(ck, 60, 60, [40, 160, 90])),
    backdrop: store.add(
      makePng(ck, 300, 300, (c, ck) => {
        const p = new ck.Paint();
        p.setShader(ck.Shader.MakeLinearGradient([0, 0], [300, 300], [ck.Color(250, 220, 200), ck.Color(200, 220, 250)], null, ck.TileMode.Clamp));
        c.drawPaint(p);
        p.delete();
      }),
    ),
    broken: store.add(new TextEncoder().encode("definitely not an image")),
  };

  const preset: Preset = {
    schemaVersion: 1,
    id: "preset_sale_card",
    name: "Sale card",
    artboard: { width: 540, height: 540, background: "#F4EFE6" },
    inputs: [
      { key: "backdrop", type: "image", name: "Backdrop", required: false },
      { key: "product", type: "image", name: "Product", required: true },
      { key: "title", type: "text", name: "Title", required: true },
      { key: "tagline", type: "text", name: "Tagline", required: false },
    ],
    fonts: [
      { family: "Fraunces", weight: 700, asset: fraunces },
      { family: "Inter", weight: 400, asset: inter },
    ],
    layers: [
      {
        id: "layer_backdrop", name: "Backdrop", type: "image", content: { type: "input", key: "backdrop" },
        box: { x: 0, y: 0, width: 540, height: 540 }, visible: true, opacity: 0.6, blendMode: "multiply",
        style: { objectFit: "cover", objectPosition: { x: 0.5, y: 0.5 }, trim: false },
      },
      {
        id: "layer_product", name: "Product", type: "image", content: { type: "input", key: "product" },
        box: { x: 290, y: 60, width: 220, height: 420 }, visible: true, opacity: 1, blendMode: "normal",
        style: { objectFit: "contain", objectPosition: { x: 0.5, y: 1 }, trim: false },
      },
      {
        id: "layer_title", name: "Title", type: "text", content: { type: "input", key: "title" },
        box: { x: 30, y: 60, width: 240, height: 200 }, visible: true, opacity: 1, blendMode: "normal",
        style: {
          fontFamily: "Fraunces", fontWeight: 700, fontSize: 56, minFontSize: defaultMinFontSize(56), color: "#1A1A2E",
          textAlign: "left", verticalAlign: "top", lineHeight: 1.1, letterSpacing: -0.01,
        },
      },
      {
        id: "layer_tagline", name: "Tagline", type: "text", content: { type: "input", key: "tagline" },
        box: { x: 30, y: 400, width: 240, height: 80 }, visible: true, opacity: 1, blendMode: "normal",
        style: {
          fontFamily: "Inter", fontWeight: 400, fontSize: 20, minFontSize: defaultMinFontSize(20), color: "#3A3A4A",
          textAlign: "left", verticalAlign: "bottom", lineHeight: 1.3, letterSpacing: 0.02,
        },
      },
    ],
  };
  return { store, preset, assets };
}

export function inputSet(name: string, values: InputSet["values"]): InputSet {
  return { id: `set_${name}`, name, values };
}
