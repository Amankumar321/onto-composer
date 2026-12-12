// Inspector panel for text layers.
import { AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowUpToLine, FoldVertical, Type } from "lucide-react";
import { ColorField, Field, NativeSelect, NumberField, Section, Segmented } from "../../ui/kit/fields";
import type { LayerInspectorProps } from "../../ui/layerUi";
import type { TextPlan } from "./core";
import type { TextLayer, TextStyle } from "./schema";

export const TextIcon = Type;

export function TextInspector({ layer, preset, plan, onLive, onCommit, onCancel }: LayerInspectorProps<TextLayer, Partial<TextStyle>>) {
  const s = layer.style;
  const families = [...new Set(preset.fonts.map((f) => f.family))];
  const weights = preset.fonts.filter((f) => f.family === s.fontFamily).map((f) => f.weight);
  const tp = plan as TextPlan | undefined;
  const sizeHint =
    tp && tp.type === "text"
      ? tp.overflow
        ? <span className="text-red-600">Doesn't fit even at {s.minFontSize}px</span>
        : tp.shrunk
          ? <span>ⓘ shown at {tp.fontSize}px to fit</span>
          : null
      : null;
  const num = (key: keyof TextStyle, props: { step?: number; min?: number; max?: number; suffix?: string }) => (
    <NumberField
      ariaLabel={key}
      value={s[key] as number}
      onLive={(v) => onLive({ [key]: v })}
      onCommit={(v) => onCommit({ [key]: v })}
      onCancel={onCancel}
      {...props}
    />
  );
  return (
    <Section title="Text">
      <Field label="Font">
        <NativeSelect ariaLabel="Font family" value={s.fontFamily} options={families.map((f) => ({ value: f, label: f }))} onChange={(v) => onCommit({ fontFamily: v })} />
      </Field>
      <Field label="Weight">
        <NativeSelect
          ariaLabel="Font weight"
          value={String(s.fontWeight)}
          options={weights.map((w) => ({ value: String(w), label: String(w) }))}
          onChange={(v) => onCommit({ fontWeight: Number(v) })}
        />
      </Field>
      <Field label="Size" hint={sizeHint}>
        <div className="grid grid-cols-2 gap-2">
          {num("fontSize", { min: 1, max: 2000, suffix: "px" })}
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-muted-foreground">min</span>
            {num("minFontSize", { min: 1, max: 2000, suffix: "px" })}
          </div>
        </div>
      </Field>
      <Field label="Color">
        <ColorField value={s.color} onLive={(c) => onLive({ color: c })} onCommit={(c) => onCommit({ color: c })} />
      </Field>
      <Field label="Align">
        <Segmented
          value={s.textAlign}
          onChange={(v) => onCommit({ textAlign: v })}
          options={[
            { value: "left", label: <AlignLeft className="size-3.5" />, title: "Align left" },
            { value: "center", label: <AlignCenter className="size-3.5" />, title: "Align center" },
            { value: "right", label: <AlignRight className="size-3.5" />, title: "Align right" },
          ]}
        />
      </Field>
      <Field label="Vertical">
        <Segmented
          value={s.verticalAlign}
          onChange={(v) => onCommit({ verticalAlign: v })}
          options={[
            { value: "top", label: <ArrowUpToLine className="size-3.5" />, title: "Top" },
            { value: "middle", label: <FoldVertical className="size-3.5" />, title: "Middle" },
            { value: "bottom", label: <ArrowDownToLine className="size-3.5" />, title: "Bottom" },
          ]}
        />
      </Field>
      <Field label="Line height">{num("lineHeight", { step: 0.05, min: 0.1, max: 10, suffix: "×" })}</Field>
      <Field label="Letter spacing">{num("letterSpacing", { step: 0.01, min: -1, max: 2, suffix: "em" })}</Field>
    </Section>
  );
}
