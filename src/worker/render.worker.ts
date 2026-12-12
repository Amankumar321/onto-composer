/// <reference lib="webworker" />
// Step 0: the one render worker. Loads CanvasKit once, renders the spike scene, returns pixels + hash.
import CanvasKitInit from "canvaskit-wasm";
import wasmUrl from "canvaskit-wasm/bin/canvaskit.wasm?url";
import { renderSpike, sha256Hex, SPIKE_SIZE } from "../core/render/spike";

export type WorkerRequest = { type: "spike" };
export type WorkerResponse =
  | { type: "spike"; pixels: Uint8Array; width: number; height: number; hash: string; missingGlyphs: boolean; ms: number }
  | { type: "error"; message: string };

const ckReady = CanvasKitInit({ locateFile: () => wasmUrl });
const fontReady = fetch(`${import.meta.env.BASE_URL}demo/fonts/Inter_400Regular.ttf`).then(async (r) => {
  if (!r.ok) throw new Error(`font fetch failed: ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
});

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  try {
    if (e.data.type !== "spike") return;
    const [ck, font] = await Promise.all([ckReady, fontReady]);
    const t0 = performance.now();
    const r = renderSpike(ck, font);
    const hash = await sha256Hex(r.pixels);
    const msg: WorkerResponse = {
      type: "spike",
      pixels: r.pixels,
      ...SPIKE_SIZE,
      hash,
      missingGlyphs: r.missingGlyphs,
      ms: Math.round(performance.now() - t0),
    };
    self.postMessage(msg, [r.pixels.buffer]);
  } catch (err) {
    const msg: WorkerResponse = { type: "error", message: err instanceof Error ? err.message : String(err) };
    self.postMessage(msg);
  }
};
