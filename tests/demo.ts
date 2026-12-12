// Loads the real demo assets from public/demo for tests (same files the app serves).
import { readFileSync } from "node:fs";
import type { PickedFile } from "../src/core/csv/fromCsv";
import { demoPreset, type DemoManifest } from "../src/demo/demoPreset";
import { MemoryStore } from "./helpers";

export function loadDemo() {
  const manifest: DemoManifest = JSON.parse(readFileSync("public/demo/manifest.json", "utf8"));
  const store = new MemoryStore();
  const files: PickedFile[] = [];
  for (const path of Object.keys(manifest)) {
    const ref = store.add(new Uint8Array(readFileSync(`public/demo/${path}`)));
    files.push({ path, ref });
  }
  return { manifest, store, files, preset: demoPreset(manifest), csv: readFileSync("public/demo/demo.csv", "utf8") };
}
