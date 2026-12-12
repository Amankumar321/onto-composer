// Main-thread file store: bytes by content hash. (Persisted to IndexedDB in step 4; in memory for now.)
import type { PickedFile } from "../core/csv/fromCsv";
import { assetRefOf } from "../core/hash";
import type { AssetRef } from "../core/schema/common";
import type { DemoManifest } from "../demo/demoPreset";
import type { AssetSource } from "../worker/client";

const bytesByRef = new Map<AssetRef, Uint8Array>();
const nameByRef = new Map<AssetRef, string>();

export const assetSource: AssetSource = { get: (ref) => bytesByRef.get(ref) };

export async function addAsset(bytes: Uint8Array, name: string): Promise<AssetRef> {
  const ref = await assetRefOf(bytes);
  bytesByRef.set(ref, bytes);
  if (!nameByRef.has(ref)) nameByRef.set(ref, name);
  return ref;
}

export const assetName = (ref: AssetRef) => nameByRef.get(ref);
export const hasAsset = (ref: AssetRef) => bytesByRef.has(ref);

/** Fetches every demo file and checks it against the committed manifest (nothing changes silently). */
export async function loadDemoAssets(): Promise<{ manifest: DemoManifest; files: PickedFile[]; csv: string }> {
  const base = `${import.meta.env.BASE_URL}demo/`;
  const manifest: DemoManifest = await (await fetch(`${base}manifest.json`)).json();
  const files = await Promise.all(
    Object.entries(manifest).map(async ([path, expected]) => {
      const res = await fetch(base + path);
      if (!res.ok) throw new Error(`demo file ${path}: HTTP ${res.status}`);
      const ref = await addAsset(new Uint8Array(await res.arrayBuffer()), path.split("/").pop()!);
      if (ref !== expected) throw new Error(`demo file ${path} doesn't match its manifest hash`);
      return { path, ref };
    }),
  );
  const csv = await (await fetch(`${base}demo.csv`)).text();
  return { manifest, files, csv };
}
