// Left panel: the preset's inputs (its blanks) and its layers (top of list = front).
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import * as A from "../../core/actions/presetActions";
import { contentOf } from "../../core/schema/common";
import type { Layer, Preset } from "../../core/schema/preset";
import { useApp } from "../../state/app";
import { useSession } from "../../state/session";
import { InlineText, RequiredToggle, Section } from "../kit/fields";
import { inputTypeUi } from "../inputTypeUi";
import { layerUi } from "../layerUi";

export function LayersPanel({ presetId, preset }: { presetId: string; preset: Preset }) {
  const apply = useApp((s) => s.apply);
  const { selectedLayerId, select, rendered } = useSession();
  const sev = new Map<string, "error" | "warning">();
  for (const i of rendered?.issues ?? []) if (i.layerId && sev.get(i.layerId) !== "error") sev.set(i.layerId, i.severity);

  const add = (type: Layer["type"]) => {
    let id: string | null = null;
    apply(presetId, (p) => {
      const r = A.addLayer(p, type);
      id = r.layerId;
      return r.preset;
    });
    if (id) select(id);
  };

  return (
    <div className="text-sm">
      <InputsSection presetId={presetId} preset={preset} />
      <Section
        title="Layers"
        right={
          <div className="flex gap-1">
            {(Object.keys(layerUi) as Layer["type"][]).map((type) => {
              const { icon: Icon, label } = layerUi[type];
              return (
                <Button key={type} size="xs" variant="outline" onClick={() => add(type)} title={`Add a ${label.toLowerCase()} layer`}>
                  <Plus className="size-3" />
                  <Icon className="size-3" />
                </Button>
              );
            })}
          </div>
        }
      >
        <ul className="space-y-0.5">
          {[...preset.layers].reverse().map((l) => {
            const Icon = layerUi[l.type].icon;
            const isSel = l.id === selectedLayerId;
            const s = sev.get(l.id);
            return (
              <li
                key={l.id}
                className={cn("group flex items-center gap-1.5 rounded px-1.5 py-1", isSel ? "bg-sky-100" : "hover:bg-muted")}
                onClick={() => select(l.id)}
              >
                <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                <span className={cn("flex-1 truncate text-xs", !l.visible && "text-muted-foreground line-through")}>{l.name}</span>
                {s && <span className={cn("size-2 rounded-full", s === "error" ? "bg-red-500" : "bg-amber-500")} title={s} />}
                <div className={cn("flex items-center gap-0.5", !isSel && "opacity-0 group-hover:opacity-100")}>
                  <IconBtn label="Bring forward" onClick={() => apply(presetId, (p) => A.reorderLayer(p, l.id, "up"))}>
                    <ArrowUp />
                  </IconBtn>
                  <IconBtn label="Send backward" onClick={() => apply(presetId, (p) => A.reorderLayer(p, l.id, "down"))}>
                    <ArrowDown />
                  </IconBtn>
                  <IconBtn
                    label="Duplicate"
                    onClick={() => {
                      let id: string | null = null;
                      apply(presetId, (p) => {
                        const r = A.duplicateLayer(p, l.id);
                        id = r.layerId;
                        return r.preset;
                      });
                      if (id) select(id);
                    }}
                  >
                    <Copy />
                  </IconBtn>
                  <IconBtn
                    label="Delete"
                    onClick={() => {
                      apply(presetId, (p) => A.removeLayer(p, l.id));
                      select(null);
                    }}
                  >
                    <Trash2 />
                  </IconBtn>
                </div>
                <IconBtn label={l.visible ? "Hide" : "Show"} onClick={() => apply(presetId, (p) => A.setLayerProps(p, l.id, { visible: !l.visible }))}>
                  {l.visible ? <Eye /> : <EyeOff />}
                </IconBtn>
              </li>
            );
          })}
        </ul>
      </Section>
    </div>
  );
}

function InputsSection({ presetId, preset }: { presetId: string; preset: Preset }) {
  const apply = useApp((s) => s.apply);
  const used = new Set(preset.layers.flatMap((l) => { const c = contentOf(l); return c?.type === "input" ? [c.key] : []; }));
  return (
    <Section title="Inputs">
      <ul className="space-y-0.5">
        {preset.inputs.map((i) => (
          <li key={i.key} className="group rounded px-1.5 py-1 hover:bg-muted">
            <div className="flex items-center gap-1">
              {(() => { const Icon = inputTypeUi[i.type].icon; return <Icon className="size-3.5 shrink-0 text-muted-foreground" />; })()}
              <InlineText ariaLabel={`Rename input ${i.key}`} className="flex-1 text-xs" value={i.name} onCommit={(name) => apply(presetId, (p) => A.updateInput(p, i.key, { name }))} />
              <RequiredToggle required={i.required} onChange={(required) => apply(presetId, (p) => A.updateInput(p, i.key, { required }))} />
            </div>
            <div className="flex h-5 items-center gap-1 pl-5 text-[10px] text-muted-foreground">
              <span title="The key never changes: it is the CSV column name and what layers and wires point to">
                key <code>{i.key}</code>
              </span>
              {!used.has(i.key) && <span className="rounded bg-muted px-1">unused</span>}
              <div className="ml-auto flex items-center gap-0.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
              <IconBtn label="Move up (Composer port order)" onClick={() => apply(presetId, (p) => A.reorderInput(p, i.key, "up"))}>
                <ArrowUp />
              </IconBtn>
              <IconBtn label="Move down" onClick={() => apply(presetId, (p) => A.reorderInput(p, i.key, "down"))}>
                <ArrowDown />
              </IconBtn>
              <IconBtn label="Delete input" onClick={() => apply(presetId, (p) => A.removeInput(p, i.key))}>
                <Trash2 />
              </IconBtn>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick(): void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="grid size-5 place-items-center rounded text-muted-foreground hover:bg-background hover:text-foreground [&_svg]:size-3"
    >
      {children}
    </button>
  );
}
