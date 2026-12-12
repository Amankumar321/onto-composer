// Batch results as data. report.json is also determinism evidence: it holds the pixel hash of every row
// and the engine version, and has no timestamps, so the same preset + CSV + engine gives the same report.
import type { CsvRowIssue } from "../csv/fromCsv";
import { canShip, type Issue } from "../render/issues";
import type { Preset } from "../schema/preset";

export interface RowOutcome {
  name: string;
  /** Problems found while reading the CSV row (e.g. a file it names wasn't picked). */
  csvIssues: CsvRowIssue[];
  rendered?: { hash: string; issues: Issue[]; engine: { renderer: string; skia: string } };
  /** The render itself failed (worker crash etc.). */
  failure?: string;
}

/** A row ships only if the CSV row was clean, it rendered, and the render has no errors. */
export const rowOk = (o: RowOutcome) => o.csvIssues.length === 0 && !o.failure && !!o.rendered && canShip(o.rendered);

export const rowFile = (o: RowOutcome) => `${o.name}.png`;

export interface BatchReport {
  preset: { id: string; name: string };
  engine: { renderer: string; skia: string } | null;
  summary: { rows: number; ok: number; failed: number };
  rows: {
    name: string;
    status: "ok" | "failed";
    file: string | null;
    pixelsSha256: string | null;
    problems: { code: string; severity: string; message: string; layerId?: string; inputKey?: string }[];
  }[];
}

export function buildReport(preset: Preset, outcomes: RowOutcome[]): BatchReport {
  const rows = outcomes.map((o) => {
    const ok = rowOk(o);
    return {
      name: o.name,
      status: ok ? ("ok" as const) : ("failed" as const),
      file: ok ? rowFile(o) : null,
      pixelsSha256: o.rendered?.hash ?? null,
      problems: [
        ...o.csvIssues.map((i) => ({ ...i, severity: "error" })),
        ...(o.failure ? [{ code: "render_failed", severity: "error", message: o.failure }] : []),
        ...(o.rendered?.issues ?? []),
      ],
    };
  });
  const ok = rows.filter((r) => r.status === "ok").length;
  return {
    preset: { id: preset.id, name: preset.name },
    engine: outcomes.find((o) => o.rendered)?.rendered?.engine ?? null,
    summary: { rows: rows.length, ok, failed: rows.length - ok },
    rows,
  };
}
