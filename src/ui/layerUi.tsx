// UI layer registry (the React half of a layer type). Adding a layer type = one line here + one in core.
import type { ComponentType } from "react";
import type { LucideIcon } from "lucide-react";
import type { BasePlan } from "../core/registry/layerType";
import type { Layer, Preset } from "../core/schema/preset";
import { ImageIcon, ImageInspector } from "../layers/image/ui";
import { RectIcon, RectInspector } from "../layers/rect/ui";
import { TextIcon, TextInspector } from "../layers/text/ui";

export interface LayerInspectorProps<L, Patch> {
  layer: L;
  preset: Preset;
  plan?: BasePlan;
  onLive(patch: Patch): void; // preview while typing / dragging a picker
  onCommit(patch: Patch): void; // one named action
  onCancel(): void;
}

export interface LayerUi {
  icon: LucideIcon;
  label: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Inspector: ComponentType<LayerInspectorProps<any, any>>;
}

export const layerUi: Record<Layer["type"], LayerUi> = {
  text: { icon: TextIcon, label: "Text", Inspector: TextInspector },
  image: { icon: ImageIcon, label: "Image", Inspector: ImageInspector },
  rect: { icon: RectIcon, label: "Shape", Inspector: RectInspector },
};
