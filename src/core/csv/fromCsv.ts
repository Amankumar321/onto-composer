// CSV → InputSets. One row = one input set. Headers match input keys (or names, slugified).
// Image cells are file names, matched by basename (case-insensitive) against the files the user picked.
import Papa from "papaparse";
import type { AssetRef, Value } from "../schema/common";
import type { InputSet, Preset } from "../schema/preset";

export interface CsvRowIssue {
  code: "file_not_found" | "file_ambiguous";
  message: string;
  inputKey: string;
}
export interface CsvRow {
  set: InputSet;
  issues: CsvRowIssue[];
}
export type CsvResult = { ok: true; rows: CsvRow[]; unusedColumns: string[] } | { ok: false; error: string };

/** A picked file: its path (or name) and its content hash. */
export interface PickedFile {
  path: string;
  ref: AssetRef;
}

/** Same rule as input keys: "Product Image" → "product_image". */
export function slugify(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/^(\d)/, "_$1");
}

export const basename = (p: string) => (p.split(/[\\/]/).pop() ?? p).toLowerCase();

export function fromCsv(text: string, preset: Preset, files: PickedFile[]): CsvResult {
  const parsed = Papa.parse<string[]>(text.replace(/^﻿/, ""), { skipEmptyLines: "greedy" });
  const [header, ...body] = parsed.data;
  if (!header || header.length === 0) return { ok: false, error: "The CSV is empty." };

  // Map each column to an input key (or the special "name" column).
  const columnKey = header.map((h) => {
    const slug = slugify(h);
    if (slug === "name") return "name";
    const input = preset.inputs.find((i) => i.key === slug || slugify(i.name) === slug);
    return input?.key ?? null;
  });
  const missing = preset.inputs.filter((i) => i.required && !columnKey.includes(i.key));
  if (missing.length > 0) {
    const expected = preset.inputs.map((i) => `${i.key}${i.required ? "" : " (optional)"}`).join(", ");
    return {
      ok: false,
      error: `Missing column${missing.length > 1 ? "s" : ""}: ${missing.map((i) => i.key).join(", ")}. Expected columns: name (optional), ${expected}.`,
    };
  }

  const byName = new Map<string, AssetRef[]>();
  for (const f of files) {
    const list = byName.get(basename(f.path)) ?? [];
    if (!list.includes(f.ref)) list.push(f.ref);
    byName.set(basename(f.path), list);
  }

  const usedNames = new Map<string, number>();
  const rows: CsvRow[] = body.map((cells, r) => {
    const values: Record<string, Value> = {};
    const issues: CsvRowIssue[] = [];
    let name = "";
    header.forEach((_, c) => {
      const key = columnKey[c];
      const cell = (cells[c] ?? "").trim();
      if (!key) return;
      if (key === "name") {
        name = cell;
        return;
      }
      if (cell === "") return; // empty cell = no value (required → missing_input at render)
      const input = preset.inputs.find((i) => i.key === key)!;
      if (input.type === "text") {
        values[key] = cells[c] ?? "";
      } else {
        const refs = byName.get(basename(cell)) ?? [];
        if (refs.length === 1) values[key] = { asset: refs[0]! };
        else if (refs.length === 0) issues.push({ code: "file_not_found", message: `No picked file named "${cell}"`, inputKey: key });
        else issues.push({ code: "file_ambiguous", message: `${refs.length} different picked files are named "${cell}"`, inputKey: key });
      }
    });
    // Unique, stable set names: "row-3", or the name column with -2, -3 suffixes on repeats.
    const base = slugify(name) || `row-${r + 1}`;
    const n = (usedNames.get(base) ?? 0) + 1;
    usedNames.set(base, n);
    const setName = n === 1 ? base : `${base}-${n}`;
    return { set: { id: `set_${setName}`, name: setName, values }, issues };
  });

  const unusedColumns = header.filter((_, c) => columnKey[c] === null);
  return { ok: true, rows, unusedColumns };
}
