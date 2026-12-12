// Input sets that are derived, never stored.
import type { InputSet, Preset } from "./schema/preset";

export const PLACEHOLDER_SET_ID = "set_placeholders";

/** "Placeholders": each input's placeholder value. One render mode everywhere (no special preview path). */
export function placeholderSet(preset: Preset): InputSet {
  const values: InputSet["values"] = {};
  for (const i of preset.inputs) if (i.placeholder !== undefined) values[i.key] = i.placeholder;
  return { id: PLACEHOLDER_SET_ID, name: "placeholders", values };
}
