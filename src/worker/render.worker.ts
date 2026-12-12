/// <reference lib="webworker" />
// The one render worker: loads CanvasKit once, keeps decode caches, renders one request at a time.
import CanvasKitInit from "canvaskit-wasm";
import wasmUrl from "canvaskit-wasm/bin/canvaskit.wasm?url";
import { encodePng } from "../core/render/png";
import { Renderer, type AssetStore } from "../core/render/render";
import { sha256Hex } from "../core/hash";
import type { AssetRef } from "../core/schema/common";
import type { FromWorker, ToWorker } from "./protocol";

const files = new Map<AssetRef, Uint8Array>();
const store: AssetStore = { get: async (ref) => files.get(ref) };
const ready = CanvasKitInit({ locateFile: () => wasmUrl }).then((ck) => ({ ck, renderer: new Renderer(ck, store) }));

const post = (msg: FromWorker, transfer: Transferable[] = []) => self.postMessage(msg, transfer);

self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  if (msg.type === "assets") {
    for (const f of msg.files) files.set(f.ref, f.bytes);
    return;
  }
  const { ck, renderer } = await ready;
  try {
    if (msg.type === "render") {
      const t0 = performance.now();
      const r = await renderer.render(msg.preset, msg.inputSet);
      const hash = await sha256Hex(r.image.pixels);
      post(
        {
          type: "rendered",
          id: msg.id,
          width: r.image.width,
          height: r.image.height,
          pixels: r.image.pixels,
          hash,
          plan: r.plan,
          issues: r.issues,
          engine: r.engine,
          ms: Math.round(performance.now() - t0),
        },
        [r.image.pixels.buffer],
      );
    } else {
      const png = encodePng(ck, { width: msg.width, height: msg.height, pixels: msg.pixels });
      post({ type: "encoded", id: msg.id, png }, [png.buffer]);
    }
  } catch (err) {
    post({ type: "failed", id: msg.id, message: err instanceof Error ? err.message : String(err) });
  }
};
