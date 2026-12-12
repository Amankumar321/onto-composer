// Loading a saved document: parse JSON → migrate step by step → validate against the CURRENT schema.
// Migrations fill new fields with the value that keeps the OLD look. A file newer than the app is refused.
import type { z } from "zod";
import { Preset, SCHEMA_VERSION } from "./preset";
import { Workflow, WORKFLOW_SCHEMA_VERSION } from "./workflow";

type Migration = (doc: Record<string, unknown>) => Record<string, unknown>;

/** migrations[n] upgrades a version-n document to n+1. Empty while we're on version 1. */
export const presetMigrations: Record<number, Migration> = {};

export type LoadResult<T> = { ok: true; value: T; migratedFrom?: number } | { ok: false; error: string };

export function loadPreset(input: unknown): LoadResult<Preset> {
  return loadVersioned(input, SCHEMA_VERSION, presetMigrations, Preset, "preset");
}

export const workflowMigrations: Record<number, Migration> = {};

export function loadWorkflow(input: unknown): LoadResult<Workflow> {
  return loadVersioned(input, WORKFLOW_SCHEMA_VERSION, workflowMigrations, Workflow, "workflow");
}

export function loadVersioned<S extends z.ZodType>(
  input: unknown,
  current: number,
  migrations: Record<number, Migration>,
  schema: S,
  what: string,
): LoadResult<z.infer<S>> {
  let doc: unknown = input;
  if (typeof doc === "string") {
    try {
      doc = JSON.parse(doc);
    } catch {
      return { ok: false, error: `This ${what} file isn't valid JSON.` };
    }
  }
  if (typeof doc !== "object" || doc === null || Array.isArray(doc)) return { ok: false, error: `This isn't a ${what} file.` };
  let d = doc as Record<string, unknown>;
  const version = d.schemaVersion;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: `This ${what} file has no valid schemaVersion.` };
  }
  if (version > current) {
    return { ok: false, error: `This ${what} was made by a newer version of the app (v${version}; this app reads up to v${current}). Update the app to open it.` };
  }
  for (let v = version; v < current; v++) {
    const m = migrations[v];
    if (!m) return { ok: false, error: `No upgrade path from ${what} v${v}.` };
    d = { ...m(d), schemaVersion: v + 1 };
  }
  const parsed = schema.safeParse(d);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, error: `Invalid ${what}: ${first ? `${first.path.join(".")}: ${first.message}` : "unknown problem"}` };
  }
  return { ok: true, value: parsed.data, ...(version < current ? { migratedFrom: version } : {}) };
}
