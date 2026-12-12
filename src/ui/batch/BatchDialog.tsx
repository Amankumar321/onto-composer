// Batch run: one preset × a list of input sets (CSV rows) → one PNG per row + report.json.
// The preset is frozen when the run starts, so edits made meanwhile don't leak into it.
// Rows run in order on the same worker as the preview; a failed row never stops the others.
import { strToU8, zipSync } from "fflate";
import { CheckCircle2, Download, FileSpreadsheet, Loader2, ShieldCheck, Upload, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import goldenFile from "../../../tests/golden/hashes.json"; // the same file CI checks: one source of truth
import { buildReport, rowFile, rowOk, type RowOutcome } from "../../core/batch/report";
import { compareRuns, summarize, type VerifyRow } from "../../core/batch/verify";
import { demoKey } from "../../core/canonicalJson";
import { fromCsv, slugify, type CsvRow, type PickedFile } from "../../core/csv/fromCsv";
import type { Preset } from "../../core/schema/preset";
import { useApp } from "../../state/app";
import { addAsset } from "../../storage/assets";
import { renderClient } from "../../worker/instance";
import { downloadBlob } from "../exportPng";
import { cn } from "@/lib/utils";

interface RowState {
  row: CsvRow;
  outcome?: RowOutcome;
  png?: Uint8Array;
  url?: string;
}

type Phase = { kind: "pick"; error?: string } | { kind: "run"; preset: Preset; rows: RowState[]; unused: string[]; done: boolean; cancelled: boolean; demoCsv: boolean };

export function BatchDialog({ preset, open, onOpenChange }: { preset: Preset; open: boolean; onOpenChange(o: boolean): void }) {
  const [phase, setPhase] = useState<Phase>({ kind: "pick" });
  const cancel = useRef(false);
  const files = useRef<HTMLInputElement>(null);

  // Thumbnail URLs live until the dialog closes or a new run starts.
  const urls = useRef<string[]>([]);
  const freeThumbs = () => {
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    urls.current = [];
  };
  useEffect(() => freeThumbs, []);

  const start = async (csv: string, picked: PickedFile[], demoCsv = false) => {
    const frozen = preset; // presets are immutable values: holding the reference freezes it
    const parsed = fromCsv(csv, frozen, picked);
    if (!parsed.ok) return setPhase({ kind: "pick", error: parsed.error });
    cancel.current = false;
    freeThumbs();
    let rows: RowState[] = parsed.rows.map((row) => ({ row }));
    const update = (i: number, patch: Partial<RowState>, done = false) => {
      rows = rows.map((r, n) => (n === i ? { ...r, ...patch } : r));
      setPhase({ kind: "run", preset: frozen, rows, unused: parsed.unusedColumns, done, cancelled: cancel.current, demoCsv });
    };
    update(-1, {});
    for (let i = 0; i < rows.length && !cancel.current; i++) {
      const { row } = rows[i]!;
      try {
        const r = await renderClient().render(frozen, row.set);
        const png = await renderClient().encodePng(r);
        const outcome: RowOutcome = { name: row.set.name, csvIssues: row.issues, rendered: { hash: r.hash, issues: r.issues, engine: r.engine } };
        const url = URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));
        urls.current.push(url);
        update(i, { outcome, png, url });
      } catch (e) {
        update(i, { outcome: { name: row.set.name, csvIssues: row.issues, failure: e instanceof Error ? e.message : String(e) } });
      }
    }
    update(-1, {}, true);
  };

  const useDemo = () => {
    const { demoCsv, files } = useApp.getState();
    void start(demoCsv, files, true);
  };

  const pickFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    const all = [...list];
    const csvFile = all.find((f) => /\.csv$/i.test(f.name));
    if (!csvFile) return setPhase({ kind: "pick", error: "Pick one .csv file together with the images it names." });
    const picked: PickedFile[] = [];
    for (const f of all) {
      if (f === csvFile) continue;
      picked.push({ path: f.webkitRelativePath || f.name, ref: await addAsset(new Uint8Array(await f.arrayBuffer()), f.name) });
    }
    void start(await csvFile.text(), picked);
  };

  const close = (o: boolean) => {
    if (!o) cancel.current = true;
    onOpenChange(o);
    if (!o) {
      setPhase({ kind: "pick" });
      freeThumbs();
    }
  };

  const expected = ["name", ...preset.inputs.map((i) => i.key)];

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-hidden sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Run batch · {preset.name}</DialogTitle>
          <DialogDescription>One PNG per CSV row. Rows with errors are reported, never exported.</DialogDescription>
        </DialogHeader>

        {phase.kind === "pick" ? (
          <div className="space-y-4 text-sm">
            <div className="flex gap-2">
              <Button onClick={useDemo}>
                <FileSpreadsheet className="size-4" /> Use the demo CSV (5 rows)
              </Button>
              <Button variant="outline" onClick={() => files.current?.click()}>
                <Upload className="size-4" /> Choose a CSV + its images…
              </Button>
              <input
                ref={files}
                type="file"
                multiple
                accept=".csv,text/csv,image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void pickFiles(e.target.files).finally(() => (e.target.value = ""))}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Columns: <code className="rounded bg-muted px-1">{expected.join(", ")}</code>. Image cells are file names, matched to the picked images by name.
            </p>
            {phase.error && <p className="rounded bg-red-50 px-3 py-2 text-xs text-red-800">{phase.error}</p>}
          </div>
        ) : (
          <Results phase={phase} onCancel={() => (cancel.current = true)} onAgain={() => setPhase({ kind: "pick" })} />
        )}
      </DialogContent>
    </Dialog>
  );
}

const nodeGoldens: Record<string, string> = goldenFile;

function Results({ phase, onCancel, onAgain }: { phase: Extract<Phase, { kind: "run" }>; onCancel(): void; onAgain(): void }) {
  const finished = phase.rows.filter((r) => r.outcome).length;
  const [verify, setVerify] = useState<{ running: boolean; rows: VerifyRow[]; goldensApply: boolean } | null>(null);
  const runVerify = async () => {
    const first: Record<string, string> = {};
    for (const r of phase.rows) if (r.outcome?.rendered) first[r.row.set.name] = r.outcome.rendered.hash;
    // Node goldens describe the untouched demo design (name and id don't change pixels) on the demo CSV rows.
    const goldensApply = phase.demoCsv && demoKey(phase.preset) === useApp.getState().demoPresetKey;
    const goldens = goldensApply ? Object.fromEntries(Object.keys(first).map((n) => [n, nodeGoldens[`demo_${n}`]!]).filter(([, h]) => h)) : null;
    setVerify({ running: true, rows: [], goldensApply });
    const again: Record<string, string> = {};
    for (const r of phase.rows) {
      if (!first[r.row.set.name]) continue;
      again[r.row.set.name] = (await renderClient().render(phase.preset, r.row.set)).hash;
    }
    setVerify({ running: false, rows: compareRuns(first, again, goldens), goldensApply });
  };
  const vSum = verify && !verify.running ? summarize(verify.rows) : null;
  const ok = phase.rows.filter((r) => r.outcome && rowOk(r.outcome));
  const folder = slugify(phase.preset.name) || "preset";

  const downloadAll = () => {
    const outcomes = phase.rows.flatMap((r) => (r.outcome ? [r.outcome] : []));
    const entries: Record<string, Uint8Array> = { [`${folder}/report.json`]: strToU8(JSON.stringify(buildReport(phase.preset, outcomes), null, 2)) };
    for (const r of ok) entries[`${folder}/${rowFile(r.outcome!)}`] = r.png!;
    downloadBlob(new Blob([zipSync(entries, { level: 0 }) as BlobPart], { type: "application/zip" }), `${folder}.zip`);
  };

  return (
    <div className="flex min-h-0 flex-col gap-3 text-xs">
      <div className="flex items-center gap-3">
        {!phase.done ? <Loader2 className="size-4 animate-spin" /> : ok.length === phase.rows.length ? <CheckCircle2 className="size-4 text-emerald-600" /> : <XCircle className="size-4 text-red-600" />}
        <span>
          {phase.done ? (phase.cancelled ? "Cancelled · " : "Done · ") : "Rendering · "}
          {finished}/{phase.rows.length} rows · {ok.length} ready
        </span>
        <div className="h-1.5 flex-1 overflow-hidden rounded bg-muted">
          <div className="h-full bg-foreground transition-all" style={{ width: `${(finished / Math.max(1, phase.rows.length)) * 100}%` }} />
        </div>
        {!phase.done ? (
          <Button size="sm" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        ) : (
          <>
            <Button size="sm" variant="ghost" onClick={onAgain}>
              New run
            </Button>
            <Button size="sm" variant="outline" onClick={() => void runVerify()} disabled={verify?.running || finished === 0} title="Render every row again and compare pixel hashes">
              {verify?.running ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />} Verify
            </Button>
            <Button size="sm" onClick={downloadAll} disabled={finished === 0}>
              <Download className="size-4" /> Download all (zip)
            </Button>
          </>
        )}
      </div>
      {vSum && (
        <p className={cn("rounded px-3 py-2", vSum.sameAsFirst === vSum.rows && vSum.matchesGolden === vSum.goldenChecked ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-800")}>
          <b>Verify:</b> rendered again, {vSum.sameAsFirst}/{vSum.rows} rows are pixel-identical to the first run.
          {verify!.goldensApply ? (
            ` ${vSum.matchesGolden}/${vSum.goldenChecked} also match the reference hashes from the automated tests (rendered in Node on Linux).`
          ) : (
            <span className="opacity-70"> (The extra check against the automated tests' reference hashes covers only the built-in demo design with the demo CSV.)</span>
          )}
        </p>
      )}
      {phase.unused.length > 0 && <p className="text-amber-800">Ignored columns (no input with that name): {phase.unused.join(", ")}</p>}

      <ul className="grid max-h-[62vh] grid-cols-3 gap-3 overflow-auto pr-1">
        {phase.rows.map(({ row, outcome, url, png }) => {
          const good = outcome && rowOk(outcome);
          const problems = outcome ? [...outcome.csvIssues, ...(outcome.failure ? [{ message: outcome.failure }] : []), ...(outcome.rendered?.issues.filter((i) => i.severity === "error") ?? [])] : [];
          return (
            <li key={row.set.id} className={cn("rounded-lg border p-2", outcome && !good && "border-red-300 bg-red-50/40")}>
              <div className="grid aspect-square place-items-center overflow-hidden rounded bg-muted">
                {url ? <img src={url} alt={row.set.name} className={cn("size-full object-contain", !good && "opacity-60")} /> : <Loader2 className="size-4 animate-spin text-muted-foreground" />}
              </div>
              <div className="mt-1.5 flex items-center gap-1.5">
                {outcome && (good ? <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" /> : <XCircle className="size-3.5 shrink-0 text-red-600" />)}
                <span className="truncate font-medium">{row.set.name}</span>
                {outcome?.rendered && <span className="ml-auto font-mono text-[10px] text-muted-foreground" title={`pixels sha256 ${outcome.rendered.hash}`}>{outcome.rendered.hash.slice(0, 8)}</span>}
                {(() => {
                  const v = verify?.rows.find((x) => x.name === row.set.name);
                  if (!v) return null;
                  const good = v.sameAsFirst && v.matchesGolden !== false;
                  return (
                    <span className={cn("text-[10px]", good ? "text-emerald-700" : "text-red-700")} title={`again: ${v.again}`}>
                      {good ? "✓" : "✗"} {v.matchesGolden === null ? "same" : "same + reference"}
                    </span>
                  );
                })()}
                {good && png && (
                  <button type="button" title="Download this PNG" className="rounded p-0.5 hover:bg-muted" onClick={() => downloadBlob(new Blob([png as BlobPart], { type: "image/png" }), rowFile(outcome))}>
                    <Download className="size-3.5" />
                  </button>
                )}
              </div>
              {problems.length > 0 && <p className="mt-1 line-clamp-2 text-red-700">{problems[0]!.message}{problems.length > 1 ? ` (+${problems.length - 1} more)` : ""}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
