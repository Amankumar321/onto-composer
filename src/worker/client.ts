// Main-thread side of the render worker. One request in flight at a time:
// the preview always jumps the queue and the newest preview replaces any waiting one (latest wins);
// batch renders run in order behind it.
import { contentOf, isAssetValue, type AssetRef, type Value } from "../core/schema/common";
import type { InputSet, Preset } from "../core/schema/preset";
import type { FromWorker, Rendered, ToWorker } from "./protocol";

export interface AssetSource {
  get(ref: AssetRef): Uint8Array | undefined;
}

type Job =
  | { kind: "render"; preset: Preset; inputSet: InputSet; resolve: (r: Rendered | null) => void; reject: (e: Error) => void }
  | { kind: "encode"; image: { width: number; height: number; pixels: Uint8Array }; resolve: (png: Uint8Array) => void; reject: (e: Error) => void };

export class RenderClient {
  private worker = new Worker(new URL("./render.worker.ts", import.meta.url), { type: "module" });
  private sent = new Set<AssetRef>();
  private nextId = 1;
  private inFlight: { id: number; job: Job } | null = null;
  private preview: Job | null = null;
  private queue: Job[] = [];

  constructor(private readonly assets: AssetSource) {
    this.worker.onmessage = (e: MessageEvent<FromWorker>) => this.onMessage(e.data);
    this.worker.onerror = (e) => this.failInFlight(new Error(e.message || "render worker crashed"));
  }

  /** Newest wins: an older waiting preview resolves with null (superseded). */
  renderPreview(preset: Preset, inputSet: InputSet): Promise<Rendered | null> {
    return new Promise((resolve, reject) => {
      this.preview?.kind === "render" && this.preview.resolve(null);
      this.preview = { kind: "render", preset, inputSet, resolve, reject };
      this.pump();
    });
  }

  /** In order, never dropped (batch runs). */
  render(preset: Preset, inputSet: InputSet): Promise<Rendered> {
    return new Promise((resolve, reject) => {
      this.queue.push({ kind: "render", preset, inputSet, resolve: (r) => resolve(r!), reject });
      this.pump();
    });
  }

  /** PNG of exactly these pixels (no re-render). */
  encodePng(image: { width: number; height: number; pixels: Uint8Array }): Promise<Uint8Array> {
    return new Promise((resolve, reject) => {
      this.queue.unshift({ kind: "encode", image, resolve, reject });
      this.pump();
    });
  }

  dispose() {
    this.worker.terminate();
  }

  private pump() {
    if (this.inFlight) return;
    const job = this.preview ?? this.queue.shift();
    if (!job) return;
    if (job === this.preview) this.preview = null;
    const id = this.nextId++;
    this.inFlight = { id, job };
    if (job.kind === "render") {
      this.sendAssets(job.preset, job.inputSet);
      this.post({ type: "render", id, preset: job.preset, inputSet: job.inputSet });
    } else {
      // Explicit fields: callers pass a whole Rendered (which has its own `id`); spreading it would replace this job's id.
      const { width, height, pixels } = job.image;
      this.post({ type: "encode", id, width, height, pixels: pixels.slice() });
    }
  }

  private sendAssets(preset: Preset, set: InputSet) {
    const refs = new Set<AssetRef>(preset.fonts.map((f) => f.asset));
    const addValue = (v: Value | undefined) => v && isAssetValue(v) && refs.add(v.asset);
    Object.values(set.values).forEach(addValue);
    preset.layers.forEach((l) => { const c = contentOf(l); if (c?.type === "fixed") addValue(c.value); });
    const files: { ref: AssetRef; bytes: Uint8Array }[] = [];
    for (const ref of refs) {
      if (this.sent.has(ref)) continue;
      const bytes = this.assets.get(ref);
      if (!bytes) continue; // the worker will report asset_missing
      files.push({ ref, bytes });
      this.sent.add(ref);
    }
    if (files.length) this.post({ type: "assets", files });
  }

  private onMessage(msg: FromWorker) {
    const cur = this.inFlight;
    if (!cur || cur.id !== msg.id) return;
    this.inFlight = null;
    const { job } = cur;
    if (msg.type === "failed") job.reject(new Error(msg.message));
    else if (msg.type === "rendered" && job.kind === "render") {
      const { type: _t, ...rendered } = msg;
      job.resolve(rendered);
    } else if (msg.type === "encoded" && job.kind === "encode") job.resolve(msg.png);
    this.pump();
  }

  private failInFlight(err: Error) {
    const cur = this.inFlight;
    this.inFlight = null;
    cur?.job.reject(err);
    this.pump();
  }

  private post(msg: ToWorker) {
    this.worker.postMessage(msg);
  }
}
