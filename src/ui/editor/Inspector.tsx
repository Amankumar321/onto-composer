// Right panel: shared layer section + the layer type's own panel (from the UI registry).
// Nothing selected → artboard settings + font list.
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import * as A from "../../core/actions/presetActions";
import { layerTypeOf } from "../../core/registry/layerTypes";
import { BLEND_MODES, contentOf, type Box } from "../../core/schema/common";
import type { Layer, Preset } from "../../core/schema/preset";
import { useApp } from "../../state/app";
import { useSession, type Draft } from "../../state/session";
import { ColorField, Field, NativeSelect, NumberField, Section } from "../kit/fields";
import { layerUi } from "../layerUi";
import { IssueList } from "./IssueList";

interface Props {
  presetId: string;
  preset: Preset; // with draft applied
  draft(d: Omit<Draft, "layerId">): void;
  commit(d: Omit<Draft, "layerId">): void;
  cancel(): void;
}

export function Inspector({ presetId, preset, draft, commit, cancel }: Props) {
  const { selectedLayerId, rendered } = useSession();
  const layer = preset.layers.find((l) => l.id === selectedLayerId);
  if (!layer) return <ArtboardInspector presetId={presetId} preset={preset} />;
  const plan = rendered?.plan.layers.find((l) => l.layerId === layer.id)?.plan;
  const issues = (rendered?.issues ?? []).filter((i) => i.layerId === layer.id);
  const ui = layerUi[layer.type];
  const box = (k: keyof Box) => (
    <NumberField
      ariaLabel={k}
      value={layer.box[k]}
      min={k === "width" || k === "height" ? 1 : undefined}
      suffix={k === "x" ? "X" : k === "y" ? "Y" : k === "width" ? "W" : "H"}
      onLive={(v) => draft({ box: { ...layer.box, [k]: v } })}
      onCommit={(v) => commit({ box: { ...layer.box, [k]: v } })}
      onCancel={cancel}
    />
  );

  return (
    <div className="text-sm">
      {issues.length > 0 && (
        <div className="border-b p-3">
          <IssueList issues={issues} />
        </div>
      )}
      <Section
        title={ui.label}
        right={
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground"
            aria-label={layer.visible ? "Hide layer" : "Show layer"}
            onClick={() => commit({ props: { visible: !layer.visible } })}
          >
            {layer.visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
          </button>
        }
      >
        <Field label="Name">
          <NameInput value={layer.name} onCommit={(name) => commit({ props: { name } })} />
        </Field>
        {layerTypeOf(layer.type).accepts !== null && <ShowsField presetId={presetId} preset={preset} layer={layer} />}
        <Field label="Box">
          <div className="grid grid-cols-2 gap-1.5">
            {box("x")}
            {box("y")}
            {box("width")}
            {box("height")}
          </div>
        </Field>
        <Field label="Opacity">
          <div className="flex items-center gap-2">
            <Slider
              className="flex-1"
              min={0}
              max={100}
              step={1}
              value={[Math.round(layer.opacity * 100)]}
              onValueChange={(v) => draft({ props: { opacity: (Array.isArray(v) ? v[0]! : (v as number)) / 100 } })}
              onValueCommitted={(v) => commit({ props: { opacity: (Array.isArray(v) ? v[0]! : (v as number)) / 100 } })}
            />
            <NumberField
              className="w-16"
              ariaLabel="opacity"
              value={Math.round(layer.opacity * 100)}
              min={0}
              max={100}
              suffix="%"
              onLive={(v) => draft({ props: { opacity: v / 100 } })}
              onCommit={(v) => commit({ props: { opacity: v / 100 } })}
              onCancel={cancel}
            />
          </div>
        </Field>
        <Field label="Blend">
          <NativeSelect
            ariaLabel="Blend mode"
            value={layer.blendMode}
            options={BLEND_MODES.map((m) => ({ value: m, label: m }))}
            onChange={(blendMode) => commit({ props: { blendMode } })}
          />
        </Field>
      </Section>
      <ui.Inspector
        layer={layer}
        preset={preset}
        plan={plan}
        onLive={(patch: Record<string, unknown>) => draft({ style: patch })}
        onCommit={(patch: Record<string, unknown>) => commit({ style: patch })}
        onCancel={cancel}
      />
    </div>
  );
}

function NameInput({ value, onCommit }: { value: string; onCommit(v: string): void }) {
  const [text, setText] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setText(value);
  }
  return (
    <Input
      className="h-7 px-2 text-xs"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text !== value && onCommit(text)}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

/** Which content the layer shows: one of the preset's inputs (of its type), or a fixed value. */
function ShowsField({ presetId, preset, layer }: { presetId: string; preset: Preset; layer: Layer }) {
  const apply = useApp((s) => s.apply);
  const accepts = layerTypeOf(layer.type).accepts;
  const content = contentOf(layer);
  if (!accepts || !content) return null;
  const matching = preset.inputs.filter((i) => i.type === accepts);
  const current = content.type === "input" ? `input:${content.key}` : "fixed";
  const options = [
    ...matching.map((i) => ({ value: `input:${i.key}`, label: `${i.name} (${i.key})` })),
    // Fixed text can be typed here; a fixed image can only be kept (it is set when the preset is made).
    ...(accepts === "text" ? [{ value: "fixed", label: "Fixed text" }] : content.type === "fixed" ? [{ value: "fixed", label: "Fixed image" }] : []),
  ];
  return (
    <>
      <Field label="Shows">
        <NativeSelect
          ariaLabel="Content"
          value={current}
          options={options}
          onChange={(v) =>
            apply(presetId, (p) =>
              A.setLayerContent(p, layer.id, v === "fixed" ? (content.type === "fixed" ? content : { type: "fixed", value: layer.name }) : { type: "input", key: v.slice(6) }),
            )
          }
        />
      </Field>
      {content.type === "fixed" && typeof content.value === "string" && (
        <Field label="Text">
          <NameInput value={content.value} onCommit={(value) => apply(presetId, (p) => A.setLayerContent(p, layer.id, { type: "fixed", value }))} />
        </Field>
      )}
    </>
  );
}

function ArtboardInspector({ presetId, preset }: { presetId: string; preset: Preset }) {
  const apply = useApp((s) => s.apply);
  const a = preset.artboard;
  return (
    <div className="text-sm">
      <Section title="Artboard">
        <Field label="Size">
          <div className="grid grid-cols-2 gap-1.5">
            <NumberField ariaLabel="Artboard width" value={a.width} min={1} max={8192} suffix="W" onCommit={(width) => apply(presetId, (p) => A.setArtboard(p, { width: Math.round(width) }))} />
            <NumberField ariaLabel="Artboard height" value={a.height} min={1} max={8192} suffix="H" onCommit={(height) => apply(presetId, (p) => A.setArtboard(p, { height: Math.round(height) }))} />
          </div>
        </Field>
        <Field label="Background">
          {a.background ? (
            <ColorField value={a.background} onLive={() => {}} onCommit={(background) => apply(presetId, (p) => A.setArtboard(p, { background }))} />
          ) : (
            <button type="button" className="text-xs underline" onClick={() => apply(presetId, (p) => A.setArtboard(p, { background: "#FFFFFF" }))}>
              Transparent — add color
            </button>
          )}
        </Field>
        {a.background && (
          <button type="button" className="text-xs text-muted-foreground underline" onClick={() => apply(presetId, (p) => A.setArtboard(p, { background: null }))}>
            Make transparent
          </button>
        )}
      </Section>
      <Section title="Fonts">
        <ul className="space-y-1 text-xs">
          {preset.fonts.map((f) => (
            <li key={`${f.family}-${f.weight}`} className="flex justify-between">
              <span>
                {f.family} {f.weight}
              </span>
              <code className="text-[10px] text-muted-foreground">{f.asset.slice(7, 15)}</code>
            </li>
          ))}
        </ul>
      </Section>
      <p className="px-3 py-3 text-xs text-muted-foreground">Select a layer on the canvas or in the Layers list to edit it.</p>
    </div>
  );
}
