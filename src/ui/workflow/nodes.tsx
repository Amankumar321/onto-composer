// The three node views. Each reads the workflow and presets from the store by node id;
// React Flow only knows ids and positions (adapter in WorkflowPage).
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { AlertTriangle, CheckCircle2, Download, Layers, ExternalLink, Plus, Trash2, XCircle } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { inputTypes } from "../../core/registry/inputTypes";
import { canShip } from "../../core/render/issues";
import type { Preset } from "../../core/schema/preset";
import { OUTPUT_PORT, type InputNode } from "../../core/schema/workflow";
import * as W from "../../core/workflow/actions";
import { composerInputSet, deadEdges, outputSource } from "../../core/workflow/evaluate";
import { useApp } from "../../state/app";
import { useSession } from "../../state/session";
import { renderClient } from "../../worker/instance";
import type { Rendered } from "../../worker/protocol";
import { updateInput } from "../../core/actions/presetActions";
import { IssueList } from "../editor/IssueList";
import { InlineText, RequiredToggle } from "../kit/fields";
import { BatchDialog } from "../batch/BatchDialog";
import { exportPng, pngName } from "../exportPng";
import { inputTypeUi } from "../inputTypeUi";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Drop a wire on this port of a Composer to add a new preset input of the wire's type. */
export const NEW_INPUT_PORT = "__new__";

const handleCls = "!size-3 !border-2 !border-background";

function Card({ title, icon, right, danger, children, className }: { title: React.ReactNode; icon?: React.ReactNode; right?: React.ReactNode; danger?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-lg border bg-background text-xs shadow-sm", danger && "border-red-400 ring-2 ring-red-100", className)}>
      <div className="flex items-center gap-1.5 border-b px-2.5 py-1.5 font-medium">
        {icon}
        <div className="min-w-0 flex-1 truncate">{title}</div>
        {right}
      </div>
      <div className="p-2.5">{children}</div>
    </div>
  );
}

// ── Input ─────────────────────────────────────────────────
export function InputNodeView({ id }: NodeProps) {
  const node = useApp((s) => s.workflow?.nodes.find((n): n is InputNode => n.id === id && n.type === "input"));
  const applyWorkflow = useApp((s) => s.applyWorkflow);
  if (!node) return null;
  const ui = inputTypeUi[node.data.inputType];
  const Icon = ui.icon;
  return (
    <Card
      className="w-56"
      icon={<Icon className="size-3.5" style={{ color: ui.color }} />}
      title={
        <input
          aria-label="Node name"
          className="nodrag w-full rounded bg-transparent px-0.5 hover:bg-muted focus:bg-muted focus:outline-none"
          value={node.data.name}
          onChange={(e) => applyWorkflow((w) => W.renameInputNode(w, id, e.target.value))}
        />
      }
      right={
        <button type="button" title="Remove node" className="nodrag rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => applyWorkflow((w) => W.removeNode(w, id))}>
          <Trash2 className="size-3" />
        </button>
      }
    >
      <ui.ValueEditor value={node.data.value} onChange={(v) => applyWorkflow((w) => W.setInputValue(w, id, v))} />
      <Handle type="source" position={Position.Right} className={handleCls} style={{ background: ui.color }} />
    </Card>
  );
}

// ── Composer ──────────────────────────────────────────────
export function ComposerNodeView({ id }: NodeProps) {
  const workflow = useApp((s) => s.workflow)!;
  const presets = useApp((s) => s.presets);
  const applyWorkflow = useApp((s) => s.applyWorkflow);
  const apply = useApp((s) => s.apply);
  const setPreviewWith = useSession((s) => s.setPreviewWith);
  const node = workflow.nodes.find((n) => n.id === id);
  if (node?.type !== "composer") return null;
  const preset = presets[node.data.presetId];

  const into = workflow.edges.filter((e) => e.to.node === id);
  const dead = deadEdges(workflow, presets);
  const set = composerInputSet(workflow, presets, id);
  const deadPorts = into.filter((e) => dead.has(e.id) && !preset?.inputs.some((i) => i.key === e.to.port));
  // Same rule as the renderer's check: absent or empty (e.g. blank text) counts as missing.
  const missing = preset?.inputs.filter((i) => i.required && (set.values[i.key] === undefined || inputTypes[i.type].isEmpty(set.values[i.key]!))) ?? [];
  const problems = into.filter((e) => dead.has(e.id)).length + missing.length;

  return (
    <Card
      className="w-64"
      danger={problems > 0}
      title="Composer"
      right={
        problems > 0 ? (
          <span className="flex items-center gap-1 text-red-600" title="Dead wires and required inputs with no value">
            <AlertTriangle className="size-3" /> {problems}
          </span>
        ) : null
      }
    >
      <div className="mb-2 flex items-center gap-1">
        <select
          aria-label="Preset"
          className="nodrag h-6 min-w-0 flex-1 rounded border bg-background px-1 text-[11px]"
          value={node.data.presetId}
          onChange={(e) => applyWorkflow((w) => W.setComposerPreset(w, presets, id, e.target.value))}
        >
          {Object.values(presets).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <a
          className="nodrag flex h-6 items-center gap-1 rounded border px-1.5 text-[11px] hover:bg-muted"
          href={`#/presets/${encodeURIComponent(node.data.presetId)}`}
          onClick={() => setPreviewWith(set.id)}
          title="Open the layout editor, previewing with these inputs"
        >
          Edit <ExternalLink className="size-3" />
        </a>
      </div>

      {preset && <LayoutSketch preset={preset} />}

      <ul className="mt-2 space-y-0.5">
        {preset?.inputs.map((input) => {
          const ui = inputTypeUi[input.type];
          const wire = into.find((e) => e.to.port === input.key);
          const bad = wire && dead.get(wire.id);
          return (
            <li key={input.key} className="relative flex items-center gap-1.5 py-0.5 pl-1" title={bad ?? undefined}>
              <Handle id={input.key} type="target" position={Position.Left} className={handleCls} style={{ background: ui.color, left: -11 }} />
              <ui.icon className="size-3" style={{ color: ui.color }} />
              <InlineText
                ariaLabel={`Rename input ${input.key}`}
                className={cn("w-24 shrink", bad && "text-red-600")}
                value={input.name}
                onCommit={(name) => apply(node.data.presetId, (p) => updateInput(p, input.key, { name }))}
              />
              <RequiredToggle required={input.required} onChange={(required) => apply(node.data.presetId, (p) => updateInput(p, input.key, { required }))} />
              {missing.includes(input) && <span className="ml-auto text-[10px] text-red-600">needs a value</span>}
              {!wire && !input.required && <span className="ml-auto text-[10px] text-muted-foreground">not wired</span>}
            </li>
          );
        })}
        {deadPorts.map((e) => (
          <li key={e.id} className="relative flex items-center gap-1.5 py-0.5 pl-1 text-red-600" title={dead.get(e.id)}>
            <Handle id={e.to.port} type="target" position={Position.Left} className={handleCls} style={{ background: "#dc2626", left: -11 }} />
            <XCircle className="size-3" />
            <span className="line-through">{e.to.port}</span>
            <button type="button" className="nodrag ml-auto rounded px-1 text-[10px] hover:bg-red-50" onClick={() => applyWorkflow((w) => W.disconnect(w, e.id))}>
              remove wire
            </button>
          </li>
        ))}
        <li className="relative flex items-center gap-1.5 py-0.5 pl-1 text-muted-foreground" title="Drop a wire here: adds an input of that type to the preset">
          <Handle id={NEW_INPUT_PORT} type="target" position={Position.Left} className={cn(handleCls, "!bg-muted-foreground")} style={{ left: -11 }} />
          <Plus className="size-3" /> new input
        </li>
      </ul>
      <Handle type="source" position={Position.Right} className={cn(handleCls, "!bg-foreground")} />
    </Card>
  );
}

/** The preset's boxes, to scale: what goes where (front layers drawn last). */
function LayoutSketch({ preset }: { preset: Preset }) {
  const { width, height } = preset.artboard;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full rounded border bg-muted/40" style={{ aspectRatio: `${width} / ${height}`, maxHeight: 140 }}>
      {preset.layers
        .filter((l) => l.visible)
        .map((l) => {
          const color = l.type === "text" ? inputTypeUi.text.color : inputTypeUi.image.color;
          return <rect key={l.id} x={l.box.x} y={l.box.y} width={l.box.width} height={l.box.height} fill={color} fillOpacity={0.12} stroke={color} strokeWidth={width / 200} />;
        })}
    </svg>
  );
}

// ── Output ────────────────────────────────────────────────
export function OutputNodeView({ id }: NodeProps) {
  const workflow = useApp((s) => s.workflow)!;
  const presets = useApp((s) => s.presets);
  const source = useMemo(() => outputSource(workflow, presets, id), [workflow, presets, id]);
  const [rendered, setRendered] = useState<Rendered | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  const [fresh, setFresh] = useState(false); // the thumbnail is the render of the current source
  useEffect(() => {
    setFresh(false);
    if (!source) return setRendered(null);
    let cancelled = false;
    renderClient()
      .renderPreview(source.preset, source.inputSet)
      .then((r) => {
        if (cancelled || !r) return;
        setRendered(r);
        setFresh(true);
        setError(null);
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [source]);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !rendered) return;
    c.width = rendered.width;
    c.height = rendered.height;
    c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(rendered.pixels), rendered.width, rendered.height), 0, 0);
  }, [rendered]);

  const [batchOpen, setBatchOpen] = useState(false);
  const issues = rendered?.issues ?? [];
  const ok = rendered && canShip(rendered);
  return (
    <Card className="w-64" title="Output" danger={!!rendered && !ok}>
      <Handle id={OUTPUT_PORT} type="target" position={Position.Left} className={cn(handleCls, "!bg-foreground")} />
      {!source ? (
        <p className="py-6 text-center text-muted-foreground">Wire a Composer into this node.</p>
      ) : (
        <>
          <div className="relative overflow-hidden rounded border bg-[repeating-conic-gradient(#f1f1f1_0_25%,#fff_0_50%)] bg-[length:12px_12px]">
            <canvas ref={canvas} className="block h-auto w-full" />
            {!rendered && <div className="grid aspect-square place-items-center text-muted-foreground">Rendering…</div>}
          </div>
          {error && <p className="mt-1.5 text-red-600">{error}</p>}
          <BatchDialog preset={source.preset} open={batchOpen} onOpenChange={setBatchOpen} />
          {rendered && (
            <div className="mt-1.5 space-y-1.5">
              <div className="flex items-center gap-1">
                {ok ? <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" /> : <XCircle className="size-3.5 shrink-0 text-red-600" />}
                <span className={cn("truncate", ok ? "text-emerald-700" : "text-red-700")}>{ok ? "Ready to export" : "Fix errors to export"}</span>
              </div>
              <p className="flex gap-1 font-mono text-[10px] text-muted-foreground">
                <span>
                  {rendered.width}×{rendered.height} · {Math.round(rendered.ms)} ms
                </span>
                <span className="ml-auto" title={`sha256 of the RGBA pixels: ${rendered.hash}`}>
                  {rendered.hash.slice(0, 10)}
                </span>
              </p>
              {issues.length > 0 && (
                <div className="nowheel max-h-28 overflow-auto">
                  <IssueList issues={issues} />
                </div>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                <Button size="xs" variant="outline" className="nodrag" onClick={() => setBatchOpen(true)} title="Render this preset for every row of a CSV">
                  <Layers className="size-3" /> Run batch…
                </Button>
                <Button
                  size="xs"
                  className="nodrag"
                  disabled={!ok || !fresh}
                  title={!fresh ? "Rendering…" : ok ? "Download exactly these pixels" : "Fix the errors first"}
                  onClick={() => source && void exportPng(rendered, pngName(source.preset.name, "workflow"))}
                >
                  <Download className="size-3" /> Export PNG
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
