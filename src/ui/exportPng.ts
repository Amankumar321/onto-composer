// Export = encode the exact pixel buffer already on screen (no re-render), then a native download.
import { slugify } from "../core/csv/fromCsv";
import { useApp } from "../state/app";
import { renderClient } from "../worker/instance";
import type { Rendered } from "../worker/protocol";

export const pngName = (presetName: string, setName: string) => `${slugify(presetName) || "preset"}__${slugify(setName) || "inputs"}.png`;

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function exportPng(rendered: Rendered, filename: string) {
  try {
    const png = await renderClient().encodePng(rendered);
    downloadBlob(new Blob([png as BlobPart], { type: "image/png" }), filename);
    useApp.getState().showToast(`Exported ${filename} · pixels sha256 ${rendered.hash.slice(0, 12)} (same as the preview)`);
  } catch (e) {
    useApp.getState().showToast(`Export failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}
