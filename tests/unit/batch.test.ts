// Batch = the demo CSV through the real renderer → report.json. Hashes must equal the golden hashes.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildReport, type RowOutcome } from "../../src/core/batch/report";
import { fromCsv } from "../../src/core/csv/fromCsv";
import { Renderer } from "../../src/core/render/render";
import { loadDemo } from "../demo";
import { loadCk, sha256 } from "../helpers";

const goldens: Record<string, string> = JSON.parse(readFileSync("tests/golden/hashes.json", "utf8"));

async function runBatch(csv: string) {
  const { preset, files, store } = loadDemo();
  const parsed = fromCsv(csv, preset, files);
  if (!parsed.ok) throw new Error(parsed.error);
  const renderer = new Renderer(await loadCk(), store);
  const outcomes: RowOutcome[] = [];
  for (const row of parsed.rows) {
    const r = await renderer.render(preset, row.set);
    outcomes.push({ name: row.set.name, csvIssues: row.issues, rendered: { hash: sha256(r.image.pixels), issues: r.issues, engine: r.engine } });
  }
  return buildReport(preset, outcomes);
}

describe("batch report", () => {
  it("the demo CSV: 5 rows ok, each hash equal to its golden, and the report is reproducible", async () => {
    const csv = loadDemo().csv;
    const report = await runBatch(csv);
    expect(report.summary).toEqual({ rows: 5, ok: 5, failed: 0 });
    for (const row of report.rows) expect(row.pixelsSha256, row.name).toBe(goldens[`demo_${row.name}`]);
    expect(JSON.stringify(await runBatch(csv))).toBe(JSON.stringify(report));
  }, 60_000);

  it("a row naming a file that wasn't picked fails with the reason; other rows still run", async () => {
    const csv = loadDemo().csv.replace("bottle.png", "missing.png");
    const report = await runBatch(csv);
    const bottle = report.rows.find((r) => r.name === "bottle")!;
    expect(bottle.status).toBe("failed");
    expect(bottle.file).toBeNull();
    expect(bottle.problems[0]).toMatchObject({ code: "file_not_found", severity: "error" });
    expect(report.summary.ok).toBe(4);
  }, 60_000);
});
