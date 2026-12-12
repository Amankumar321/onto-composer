// Every change to a preset is one named, pure action: (preset, args) → new preset.
// The UI, tests, scripts (and later AI agents) all edit presets only through these.
// An action that would break a rule throws ActionError with a message for the user.
import { current, produce, type Draft } from "immer";
import { slugify } from "../csv/fromCsv";
import { contentOf, type Box, type BlendMode, type Content, type InputType } from "../schema/common";
import { layerTypeOf, type LayerTypeName } from "../registry/layerTypes";
import type { Layer, Preset, PresetInput } from "../schema/preset";
import type { TextStyle } from "../../layers/text/schema";
import type { ImageStyle } from "../../layers/image/schema";

import { ActionError } from "./actionError";

export { ActionError };

const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;

function findLayer(p: Draft<Preset>, id: string): Draft<Layer> {
  const l = p.layers.find((x) => x.id === id);
  if (!l) throw new ActionError(`No layer ${id}`);
  return l;
}

const roundBox = (b: Box): Box => ({
  x: Math.round(b.x),
  y: Math.round(b.y),
  width: Math.max(1, Math.round(b.width)),
  height: Math.max(1, Math.round(b.height)),
});

// ── Layer geometry ────────────────────────────────────────
/** Move and/or resize. Artboard px, rounded to integers, width/height ≥ 1. May pass the artboard edge. */
export const setLayerBox = (p: Preset, id: string, box: Box) =>
  produce(p, (d) => {
    findLayer(d, id).box = roundBox(box);
  });

export const moveLayerBy = (p: Preset, id: string, dx: number, dy: number) =>
  produce(p, (d) => {
    const l = findLayer(d, id);
    l.box = roundBox({ ...l.box, x: l.box.x + dx, y: l.box.y + dy });
  });

// ── Shared layer props ────────────────────────────────────
export interface LayerProps {
  name?: string;
  visible?: boolean;
  opacity?: number;
  blendMode?: BlendMode;
}
export const setLayerProps = (p: Preset, id: string, props: LayerProps) =>
  produce(p, (d) => {
    const l = findLayer(d, id);
    if (props.opacity !== undefined) {
      if (!(props.opacity >= 0 && props.opacity <= 1)) throw new ActionError("Opacity must be between 0 and 1");
      l.opacity = props.opacity;
    }
    if (props.name !== undefined) l.name = props.name;
    if (props.visible !== undefined) l.visible = props.visible;
    if (props.blendMode !== undefined) l.blendMode = props.blendMode;
  });

// ── Per-type style ────────────────────────────────────────
/** Any layer type's style. The type's own rules (registry `patchStyle`) run first; the result must pass its schema. */
export const setLayerStyle = (p: Preset, id: string, patch: Record<string, unknown>) =>
  produce(p, (d) => {
    const l = findLayer(d, id) as Draft<Layer> & { style?: object };
    if (!l.style) throw new ActionError(`A ${l.type} layer has no style`);
    const def = layerTypeOf(l.type);
    const style = current(l.style);
    const next = (def.patchStyle ? def.patchStyle(style, patch, p) : { ...style, ...patch }) as object;
    const check = def.schema.safeParse({ ...current(l), style: next });
    if (!check.success) throw new ActionError(`Invalid ${l.type} style: ${check.error.issues[0]?.message ?? "unknown problem"}`);
    (l as { style: object }).style = next;
  });

/** Typed shortcuts (same action, checked layer type). */
export const setTextStyle = (p: Preset, id: string, patch: Partial<TextStyle>) => {
  if (p.layers.find((l) => l.id === id)?.type !== "text") throw new ActionError("Not a text layer");
  return setLayerStyle(p, id, patch);
};
export const setImageStyle = (p: Preset, id: string, patch: Partial<ImageStyle>) => {
  if (p.layers.find((l) => l.id === id)?.type !== "image") throw new ActionError("Not an image layer");
  return setLayerStyle(p, id, patch);
};

// ── Order (layers are back → front; "up" = toward the front) ──
export type Reorder = "up" | "down" | "front" | "back";
export const reorderLayer = (p: Preset, id: string, to: Reorder) =>
  produce(p, (d) => {
    const i = d.layers.findIndex((l) => l.id === id);
    if (i < 0) throw new ActionError(`No layer ${id}`);
    const j = to === "up" ? Math.min(i + 1, d.layers.length - 1) : to === "down" ? Math.max(i - 1, 0) : to === "front" ? d.layers.length - 1 : 0;
    const [l] = d.layers.splice(i, 1);
    d.layers.splice(j, 0, l!);
  });

// ── Add / remove ──────────────────────────────────────────
function uniqueKey(p: Preset | Draft<Preset>, name: string): string {
  const base = slugify(name) || "input";
  let key = base;
  for (let n = 2; p.inputs.some((i) => i.key === key); n++) key = `${base}_${n}`;
  return key;
}

/** Adds a layer of a type AND a new input of the matching type, wired to it. Returns the new layer id. */
/** Adds a layer of any registered type (defaults from the type's `create`). A type that shows an input
 *  also gets a new input of that type, wired to it. Returns the new layer id. */
export function addLayer(p: Preset, type: LayerTypeName, opts: { id?: string; name?: string } = {}): { preset: Preset; layerId: string } {
  const def = layerTypeOf(type);
  const layerId = opts.id ?? newId("layer");
  const count = p.layers.filter((l) => l.type === type).length + 1;
  const name = opts.name ?? `${type[0]!.toUpperCase()}${type.slice(1)} ${count}`;
  const layer: Record<string, unknown> = { ...def.create({ id: layerId, name, preset: p }) };
  layer.box = roundBox(layer.box as Box);
  const preset = produce(p, (d) => {
    if (def.accepts) {
      const key = uniqueKey(d, name);
      d.inputs.push({ key, type: def.accepts, name, required: false });
      layer.content = { type: "input", key };
    }
    d.layers.push(layer as Layer);
  });
  return { preset, layerId };
}

/** Removes the layer. Its input stays (shown as "unused") so no data is lost. */
export const removeLayer = (p: Preset, id: string) =>
  produce(p, (d) => {
    const i = d.layers.findIndex((l) => l.id === id);
    if (i < 0) throw new ActionError(`No layer ${id}`);
    d.layers.splice(i, 1);
  });

/** Copies the layer just in front of the original, offset by 20px, showing the same content. */
export function duplicateLayer(p: Preset, id: string, newLayerId = newId("layer")): { preset: Preset; layerId: string } {
  const preset = produce(p, (d) => {
    const i = d.layers.findIndex((l) => l.id === id);
    if (i < 0) throw new ActionError(`No layer ${id}`);
    const src = d.layers[i]!;
    const copy = JSON.parse(JSON.stringify(src)) as Layer;
    copy.id = newLayerId;
    copy.name = `${src.name} copy`;
    copy.box = { ...copy.box, x: copy.box.x + 20, y: copy.box.y + 20 };
    d.layers.splice(i + 1, 0, copy);
  });
  return { preset, layerId: newLayerId };
}

export const setLayerContent = (p: Preset, id: string, content: Content) =>
  produce(p, (d) => {
    const l = findLayer(d, id);
    const accepts = layerTypeOf(l.type).accepts;
    if (accepts === null || !("content" in l)) throw new ActionError(`A ${l.type} layer shows no content`);
    if (content.type === "input") {
      const input = d.inputs.find((i) => i.key === content.key);
      if (!input) throw new ActionError(`No input "${content.key}"`);
      if (input.type !== accepts) throw new ActionError(`A ${l.type} layer can't show the ${input.type} input "${input.name}"`);
    }
    l.content = content;
  });

// ── Inputs (the preset's blanks; order = Composer port order) ──
export function addInput(p: Preset, type: InputType, name: string): { preset: Preset; key: string } {
  const key = uniqueKey(p, name);
  return { preset: produce(p, (d) => void d.inputs.push({ key, type, name, required: false })), key };
}

/** Name, required and placeholder can change; key and type are fixed after creation. */
export const updateInput = (p: Preset, key: string, patch: Partial<Pick<PresetInput, "name" | "required" | "placeholder">>) =>
  produce(p, (d) => {
    const input = d.inputs.find((i) => i.key === key);
    if (!input) throw new ActionError(`No input "${key}"`);
    Object.assign(input, patch);
  });

export const removeInput = (p: Preset, key: string) =>
  produce(p, (d) => {
    const users = d.layers.filter((l) => { const c = contentOf(l); return c?.type === "input" && c.key === key; });
    if (users.length > 0) throw new ActionError(`"${key}" is shown by ${users.map((l) => l.name).join(", ")} — change or remove those layers first`);
    d.inputs = d.inputs.filter((i) => i.key !== key);
  });

export const reorderInput = (p: Preset, key: string, to: "up" | "down") =>
  produce(p, (d) => {
    const i = d.inputs.findIndex((x) => x.key === key);
    if (i < 0) throw new ActionError(`No input "${key}"`);
    const j = to === "up" ? Math.max(0, i - 1) : Math.min(d.inputs.length - 1, i + 1);
    const [x] = d.inputs.splice(i, 1);
    d.inputs.splice(j, 0, x!);
  });

// ── Artboard ──────────────────────────────────────────────
export const setArtboard = (p: Preset, patch: Partial<Preset["artboard"]>) =>
  produce(p, (d) => {
    const next = { ...d.artboard, ...patch };
    if (!(Number.isInteger(next.width) && Number.isInteger(next.height) && next.width >= 1 && next.height >= 1 && next.width <= 8192 && next.height <= 8192)) {
      throw new ActionError("Artboard size must be whole pixels between 1 and 8192");
    }
    d.artboard = next;
  });

export const renamePreset = (p: Preset, name: string) =>
  produce(p, (d) => {
    d.name = name;
  });
