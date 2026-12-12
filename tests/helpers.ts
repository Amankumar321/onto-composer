import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import CanvasKitInit, { type Canvas, type CanvasKit } from "canvaskit-wasm";
import type { AssetRef } from "../src/core/schema/common";
import type { AssetStore } from "../src/core/render/render";

const require = createRequire(import.meta.url);
let ckPromise: Promise<CanvasKit> | undefined;
export function loadCk(): Promise<CanvasKit> {
  ckPromise ??= CanvasKitInit({ locateFile: () => require.resolve("canvaskit-wasm/bin/canvaskit.wasm") });
  return ckPromise;
}

export function refOf(bytes: Uint8Array): AssetRef {
  return `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
}

export function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** In-memory content-addressed store. */
export class MemoryStore implements AssetStore {
  private files = new Map<AssetRef, Uint8Array>();
  add(bytes: Uint8Array): AssetRef {
    const ref = refOf(bytes);
    this.files.set(ref, bytes);
    return ref;
  }
  async get(ref: AssetRef) {
    return this.files.get(ref);
  }
}

export function fontFile(name: string): Uint8Array {
  return new Uint8Array(readFileSync(`public/demo/fonts/${name}`));
}

/** A synthetic PNG drawn with Skia (deterministic test images, no external files). */
export function makePng(ck: CanvasKit, width: number, height: number, draw: (c: Canvas, ck: CanvasKit) => void): Uint8Array {
  const s = ck.MakeSurface(width, height)!;
  const c = s.getCanvas();
  c.clear(ck.TRANSPARENT);
  draw(c, ck);
  const img = s.makeImageSnapshot();
  const png = img.encodeToBytes(ck.ImageFormat.PNG, 100)!;
  img.delete();
  s.delete();
  return new Uint8Array(png);
}

/** A "product": a coloured rounded shape on transparent background. */
export function productPng(ck: CanvasKit, width: number, height: number, rgb: [number, number, number]): Uint8Array {
  return makePng(ck, width, height, (c, ck) => {
    const p = new ck.Paint();
    p.setAntiAlias(true);
    p.setColor(ck.Color(rgb[0], rgb[1], rgb[2], 1));
    c.drawRRect(ck.RRectXY(ck.XYWHRect(width * 0.1, height * 0.05, width * 0.8, height * 0.9), width * 0.15, width * 0.15), p);
    p.delete();
  });
}
