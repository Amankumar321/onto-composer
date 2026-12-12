// Session state: not saved, not undoable. Includes the live "draft" used while dragging or typing.
import { create } from "zustand";
import * as A from "../core/actions/presetActions";
import type { Box } from "../core/schema/common";
import type { Preset } from "../core/schema/preset";
import type { ImageStyle } from "../layers/image/schema";
import type { TextStyle } from "../layers/text/schema";
import type { Rendered } from "../worker/protocol";

/** A not-yet-committed change to one layer. The preview renders preset + draft; release/blur commits one action. */
export interface Draft {
  layerId: string;
  box?: Box;
  props?: A.LayerProps;
  text?: Partial<TextStyle>;
  image?: Partial<ImageStyle>;
}

export type Zoom = "fit" | "100";

interface SessionState {
  selectedLayerId: string | null;
  zoom: Zoom;
  /** Which input set the editor previews with: placeholders, or an input set id. */
  previewWith: string;
  draft: Draft | null;
  /** The latest preview render (what the screen shows = what export encodes). */
  rendered: Rendered | null;
  renderError: string | null;
  select(id: string | null): void;
  setZoom(z: Zoom): void;
  setPreviewWith(id: string): void;
  setDraft(d: Draft | null): void;
  setRendered(r: Rendered | null, error?: string | null): void;
}

export const useSession = create<SessionState>()((set) => ({
  selectedLayerId: null,
  zoom: "fit",
  previewWith: "set_placeholders",
  draft: null,
  rendered: null,
  renderError: null,
  select: (id) => set({ selectedLayerId: id }),
  setZoom: (zoom) => set({ zoom }),
  setPreviewWith: (previewWith) => set({ previewWith }),
  setDraft: (draft) => set({ draft }),
  setRendered: (rendered, renderError = null) => set({ rendered, renderError }),
}));

/** Preset + draft, built with the same actions that will commit it (so preview == committed result). */
export function withDraft(p: Preset, d: Draft | null): Preset {
  if (!d || !p.layers.some((l) => l.id === d.layerId)) return p;
  try {
    let next = p;
    if (d.box) next = A.setLayerBox(next, d.layerId, d.box);
    if (d.props) next = A.setLayerProps(next, d.layerId, d.props);
    if (d.text) next = A.setTextStyle(next, d.layerId, d.text);
    if (d.image) next = A.setImageStyle(next, d.layerId, d.image);
    return next;
  } catch {
    return p; // an invalid half-typed value just doesn't preview
  }
}

/** Commits a draft as named actions (one logical change). */
export function commitDraft(p: Preset, d: Draft): Preset {
  let next = p;
  if (d.box) next = A.setLayerBox(next, d.layerId, d.box);
  if (d.props) next = A.setLayerProps(next, d.layerId, d.props);
  if (d.text) next = A.setTextStyle(next, d.layerId, d.text);
  if (d.image) next = A.setImageStyle(next, d.layerId, d.image);
  return next;
}
