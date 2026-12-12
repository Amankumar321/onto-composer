// Preset library rules (pure). The store calls these; the UI never edits the library directly.
import { ActionError } from "./actions/actionError";
import { contentOf, isAssetValue, type AssetRef } from "./schema/common";
import type { Preset } from "./schema/preset";
import type { Workflow } from "./schema/workflow";

export const newPresetId = () => `preset_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;

/** "Save as": the same design under a new id and name (the original is untouched). */
export const copyPreset = (p: Preset, id: string, name: string): Preset => ({ ...structuredClone(p), id, name });

/** Every file a preset needs on its own (fonts, fixed images, image placeholders). */
export function presetAssets(p: Preset): AssetRef[] {
  const refs = new Set<AssetRef>(p.fonts.map((f) => f.asset));
  for (const l of p.layers) {
    const c = contentOf(l);
    if (c?.type === "fixed" && isAssetValue(c.value)) refs.add(c.value.asset);
  }
  for (const i of p.inputs) if (i.placeholder !== undefined && isAssetValue(i.placeholder)) refs.add(i.placeholder.asset);
  return [...refs];
}

/** A preset can't be deleted while a Composer uses it, or if it is the last one. */
export function checkDeletePreset(presets: Record<string, Preset>, workflow: Workflow | null, id: string) {
  if (Object.keys(presets).length <= 1) throw new ActionError("Keep at least one preset");
  if (workflow?.nodes.some((n) => n.type === "composer" && n.data.presetId === id))
    throw new ActionError("A Composer uses this preset. Point it at another preset first.");
}
