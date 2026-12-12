// The layout editor: top bar · inputs + layers · live preview · inspector.
import { AlertTriangle, ArrowLeft, Braces, CheckCircle2, Download } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import * as A from "../../core/actions/presetActions";
import { canShip } from "../../core/render/issues";
import { PLACEHOLDER_SET_ID, placeholderSet } from "../../core/inputSets";
import { composerFor, composerInputSet } from "../../core/workflow/evaluate";
import type { Box } from "../../core/schema/common";
import { useApp } from "../../state/app";
import { commitDraft, useSession, withDraft, type Draft } from "../../state/session";
import { renderClient } from "../../worker/instance";
import { exportPng, pngName } from "../exportPng";
import { NativeSelect, Segmented } from "../kit/fields";
import { Inspector } from "./Inspector";
import { IssueList } from "./IssueList";
import { LayersPanel } from "./LayersPanel";
import { PresetMenu } from "./PresetMenu";
import { Preview } from "./Preview";

export function EditorPage({ presetId }: { presetId: string }) {
  const preset = useApp((s) => s.presets[presetId]);
  const rows = useApp((s) => s.inputSets);
  const workflow = useApp((s) => s.workflow);
  const presets = useApp((s) => s.presets);
  const apply = useApp((s) => s.apply);
  const { draft, setDraft, previewWith, setPreviewWith, zoom, setZoom, rendered, setRendered, select, selectedLayerId } = useSession();
  const [showJson, setShowJson] = useState(false);

  const shown = useMemo(() => (preset ? withDraft(preset, draft) : undefined), [preset, draft]);
  // "Workflow inputs" = what the canvas wires into this preset's Composer (same evaluate() the Output node uses).
  const workflowSet = useMemo(() => {
    const c = workflow && composerFor(workflow, presetId);
    return c ? composerInputSet(workflow, presets, c.id) : undefined;
  }, [workflow, presets, presetId]);
  const inputSets = useMemo(() => (workflowSet ? [workflowSet, ...rows] : rows), [workflowSet, rows]);
  const inputSet = useMemo(
    () => (!shown ? undefined : previewWith === PLACEHOLDER_SET_ID ? placeholderSet(shown) : (inputSets.find((s) => s.id === previewWith) ?? placeholderSet(shown))),
    [shown, previewWith, inputSets],
  );

  // Render whenever the shown preset or input set changes. Newest request wins.
  // `fresh` = the buffer on screen was rendered from exactly what is shown now (export encodes only that).
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (!shown || !inputSet) return;
    let cancelled = false;
    setFresh(false);
    renderClient()
      .renderPreview(shown, inputSet)
      .then((r) => {
        if (cancelled || !r) return;
        setRendered(r);
        setFresh(true);
      })
      .catch((e: Error) => !cancelled && setRendered(null, e.message));
    return () => {
      cancelled = true;
    };
  }, [shown, inputSet, setRendered]);

  const layerDraft = useCallback(
    (d: Omit<Draft, "layerId">) => selectedLayerId && setDraft({ ...(draft?.layerId === selectedLayerId ? draft : {}), ...d, layerId: selectedLayerId }),
    [draft, selectedLayerId, setDraft],
  );
  const layerCommit = useCallback(
    (d: Omit<Draft, "layerId">) => {
      if (!selectedLayerId) return;
      apply(presetId, (p) => commitDraft(p, { ...d, layerId: selectedLayerId }));
      setDraft(null);
    },
    [apply, presetId, selectedLayerId, setDraft],
  );

  // Keyboard: arrows move (Shift ×10), Delete removes, Esc deselects, ⌘D duplicates, ⌘] / ⌘[ reorder.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable=true]")) return;
      const id = useSession.getState().selectedLayerId;
      if (e.key === "Escape") return select(null);
      if (!id) return;
      const step = e.shiftKey ? 10 : 1;
      const mv: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      const meta = e.metaKey || e.ctrlKey;
      if (mv[e.key]) {
        e.preventDefault();
        apply(presetId, (p) => A.moveLayerBy(p, id, ...mv[e.key]!));
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        apply(presetId, (p) => A.removeLayer(p, id));
        select(null);
      } else if (meta && e.key.toLowerCase() === "d") {
        e.preventDefault();
        let nid: string | null = null;
        apply(presetId, (p) => {
          const r = A.duplicateLayer(p, id);
          nid = r.layerId;
          return r.preset;
        });
        if (nid) select(nid);
      } else if (meta && (e.key === "]" || e.key === "[")) {
        e.preventDefault();
        apply(presetId, (p) => A.reorderLayer(p, id, e.key === "]" ? (e.shiftKey ? "front" : "up") : e.shiftKey ? "back" : "down"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [apply, presetId, select]);

  if (!preset || !shown) return <div className="p-8 text-sm">Preset not found. <a className="underline" href="#/">Back</a></div>;

  const issues = rendered?.issues ?? [];
  const exportable = !!rendered && fresh && !draft && canShip(rendered);
  const exportTitle = draft
    ? "Finish the edit first"
    : !rendered || !fresh
      ? "Rendering…"
      : !canShip(rendered)
        ? "Fix the errors first"
        : `Download ${pngName(preset.name, inputSet?.name ?? "")} — the exact pixels on screen`;
  const errors = issues.filter((i) => i.severity === "error").length;
  const setOptions = [
    { value: PLACEHOLDER_SET_ID, label: "Placeholders" },
    ...(workflowSet ? [{ value: workflowSet.id, label: "Workflow inputs" }] : []),
    ...rows.map((s) => ({ value: s.id, label: s.name, group: "Demo CSV (one product per row)" })),
  ];

  return (
    <div className="grid h-screen grid-rows-[48px_1fr] bg-muted/40">
      <header className="flex items-center gap-3 border-b bg-background px-3">
        <Button variant="ghost" size="sm" render={<a href="#/" />}>
          <ArrowLeft className="size-4" /> Workflow
        </Button>
        <input
          className="w-64 rounded px-2 py-1 text-sm font-medium hover:bg-muted focus:bg-muted focus:outline-none"
          value={preset.name}
          aria-label="Preset name"
          onChange={(e) => apply(presetId, (p) => A.renamePreset(p, e.target.value))}
        />
        <PresetMenu preset={preset} />
        <div className="ml-auto flex items-center gap-2 text-xs">
          <span className="text-muted-foreground">Preview with</span>
          <div className="w-40">
            <NativeSelect ariaLabel="Preview with" value={previewWith} options={setOptions} onChange={setPreviewWith} />
          </div>
          <Segmented
            value={zoom}
            onChange={setZoom}
            options={[
              { value: "fit", label: "Fit", title: "Fit to screen" },
              { value: "100", label: "100%", title: "1 artboard pixel = 1 screen pixel" },
            ]}
          />
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="outline" size="sm" className={issues.length ? (errors ? "text-red-700" : "text-amber-700") : "text-emerald-700"} />
              }
            >
              {issues.length ? <AlertTriangle className="size-4" /> : <CheckCircle2 className="size-4" />}
              {!rendered ? "Rendering…" : issues.length ? `${issues.length} issue${issues.length > 1 ? "s" : ""}` : "No issues"}
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-96 p-2" align="end">
              {issues.length ? <IssueList issues={issues} onPick={(i) => i.layerId && select(i.layerId)} /> : <p className="p-2 text-xs">Everything fits.</p>}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm" onClick={() => setShowJson(true)} title="The preset is plain data">
            <Braces className="size-4" /> JSON
          </Button>
          <Button
            size="sm"
            disabled={!exportable}
            title={exportTitle}
            onClick={() => rendered && inputSet && void exportPng(rendered, pngName(preset.name, inputSet.name))}
          >
            <Download className="size-4" /> Export PNG
          </Button>
        </div>
      </header>

      <div className="grid min-h-0 grid-cols-[260px_minmax(0,1fr)_300px]">
        <aside className="min-h-0 overflow-y-auto border-r bg-background">
          <LayersPanel presetId={presetId} preset={shown} />
        </aside>
        <main className="relative min-h-0 min-w-0 overflow-hidden">
          <Preview
            preset={shown}
            onDraftBox={(layerId: string, box: Box) => setDraft({ layerId, box })}
            onCommitBox={(layerId: string, box: Box) => {
              apply(presetId, (p) => A.setLayerBox(p, layerId, box));
              setDraft(null);
            }}
          />
          {rendered && (
            <div className="pointer-events-none absolute bottom-2 left-3 rounded bg-background/80 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              {rendered.width}×{rendered.height} · {rendered.ms} ms · pixels sha256 {rendered.hash.slice(0, 12)} · {canShip(rendered) ? "ready to export" : "fix errors to export"}
            </div>
          )}
        </main>
        <aside className="min-h-0 overflow-y-auto border-l bg-background">
          <Inspector presetId={presetId} preset={shown} draft={layerDraft} commit={layerCommit} cancel={() => setDraft(null)} />
        </aside>
      </div>

      <Dialog open={showJson} onOpenChange={setShowJson}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-hidden sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Preset JSON — the layout is plain data</DialogTitle>
          </DialogHeader>
          <pre className="max-h-[70vh] overflow-auto rounded bg-muted p-3 text-[11px] leading-snug">{JSON.stringify(preset, null, 2)}</pre>
        </DialogContent>
      </Dialog>
    </div>
  );
}
