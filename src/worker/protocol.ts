// The render worker's whole API: three message types each way. Plain typed postMessage (no RPC library).
import type { Issue } from "../core/render/issues";
import type { RenderPlan } from "../core/render/render";
import type { AssetRef } from "../core/schema/common";
import type { InputSet, Preset } from "../core/schema/preset";

export type ToWorker =
  | { type: "assets"; files: { ref: AssetRef; bytes: Uint8Array }[] } // each file is sent once
  | { type: "render"; id: number; preset: Preset; inputSet: InputSet }
  | { type: "encode"; id: number; width: number; height: number; pixels: Uint8Array }; // PNG of an exact buffer

export interface Rendered {
  id: number;
  width: number;
  height: number;
  pixels: Uint8Array; // RGBA8888 unpremultiplied sRGB
  hash: string; // sha256 of pixels → the "same pixels" proof shown in the UI
  plan: RenderPlan;
  issues: Issue[];
  engine: { renderer: string; skia: string };
  ms: number;
}

export type FromWorker =
  | ({ type: "rendered" } & Rendered)
  | { type: "encoded"; id: number; png: Uint8Array }
  | { type: "failed"; id: number; message: string };
