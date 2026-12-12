import { Square } from "lucide-react";
import { ColorField, Field, NumberField, Section } from "../../ui/kit/fields";
import type { LayerInspectorProps } from "../../ui/layerUi";
import type { RectLayer, RectStyle } from "./schema";

export const RectIcon = Square;

export function RectInspector({ layer, onLive, onCommit }: LayerInspectorProps<RectLayer, Partial<RectStyle>>) {
  return (
    <Section title="Shape">
      <Field label="Fill">
        <ColorField value={layer.style.fill} onLive={(fill) => onLive({ fill })} onCommit={(fill) => onCommit({ fill })} />
      </Field>
      <Field label="Radius">
        <NumberField ariaLabel="radius" value={layer.style.radius} min={0} suffix="px" onLive={(radius) => onLive({ radius })} onCommit={(radius) => onCommit({ radius })} />
      </Field>
    </Section>
  );
}
