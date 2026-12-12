// Document state: presets (saved; the only thing undo will touch later) + the demo input sets.
// Every preset change goes through a named action via `apply` — the UI never edits a preset directly.
import { create } from "zustand";
import { ActionError } from "../core/actions/presetActions";
import { canonicalJson } from "../core/canonicalJson";
import { checkDeletePreset, newPresetId } from "../core/library";
import { fromCsv, type PickedFile } from "../core/csv/fromCsv";
import type { InputSet, Preset } from "../core/schema/preset";
import type { Workflow } from "../core/schema/workflow";
import { demoWorkflow } from "../demo/demoWorkflow";
import { demoPreset } from "../demo/demoPreset";
import { loadDemoAssets, loadSavedAssets } from "../storage/assets";
import { clearLibrary, loadLibrary, saveLibrary } from "../storage/library";

interface AppState {
  status: "loading" | "ready" | "error";
  error?: string;
  presets: Record<string, Preset>;
  /** Sample input sets to preview with (the demo CSV rows). */
  inputSets: InputSet[];
  files: PickedFile[];
  /** The demo CSV text (batch "Use the demo CSV"). */
  demoCsv: string;
  /** canonicalJson of the untouched demo preset: Node goldens apply only to exactly this preset. */
  demoPresetKey: string;
  workflow: Workflow | null;
  toast: { message: string; at: number } | null;
  init(): Promise<void>;
  /** Throws away saved presets and workflow and starts again from the demo (user files stay). */
  resetToDemo(): void;
  /** Runs one named action on a preset. Rule violations become a toast, never a crash. */
  apply(presetId: string, action: (p: Preset) => Preset): boolean;
  /** Adds a preset (import or "save as"); a clashing id gets a new one. Returns the id used. */
  addPreset(p: Preset): string;
  deletePreset(id: string): boolean;
  /** Same as apply, for the workflow. */
  applyWorkflow(action: (w: Workflow) => Workflow): boolean;
  showToast(message: string): void;
}

let demo: (() => Pick<AppState, "presets" | "workflow">) | undefined;

export const useApp = create<AppState>()((set, get) => ({
  status: "loading",
  presets: {},
  inputSets: [],
  files: [],
  demoCsv: "",
  demoPresetKey: "",
  workflow: null,
  toast: null,

  async init() {
    if (get().status === "ready") return;
    try {
      const [{ manifest, files, csv }] = await Promise.all([loadDemoAssets(), loadSavedAssets()]);
      const preset = demoPreset(manifest);
      const parsed = fromCsv(csv, preset, files);
      const inputSets = parsed.ok ? parsed.rows.map((r) => r.set) : [];
      const seed = () => {
        // Seed the canvas from a real row so the first output differs from the placeholders.
        const row = inputSets.find((r) => r.name === "bottle") ?? inputSets[0] ?? { id: "empty", name: "empty", values: {} };
        return { presets: { [preset.id]: preset }, workflow: demoWorkflow(preset, row) };
      };
      demo = seed;
      const saved = loadLibrary();
      const lib = saved && Object.keys(saved.library.presets).length > 0 && saved.library.workflow ? saved.library : seed();
      set({ status: "ready", inputSets, files, demoCsv: csv, demoPresetKey: canonicalJson(preset), ...lib });
      if (saved?.problems.length) get().showToast(`Some saved work couldn't be loaded: ${saved.problems[0]}`);
      // Autosave: every committed change (drafts live in the session store and are never saved).
      useApp.subscribe((s, prev) => {
        if (s.presets !== prev.presets || s.workflow !== prev.workflow) saveLibrary({ presets: s.presets, workflow: s.workflow }, get().showToast);
      });
    } catch (e) {
      set({ status: "error", error: e instanceof Error ? e.message : String(e) });
    }
  },

  resetToDemo() {
    if (!demo) return;
    clearLibrary();
    set(demo());
  },

  apply(presetId, action) {
    const p = get().presets[presetId];
    if (!p) return false;
    try {
      const next = action(p);
      if (next !== p) set((s) => ({ presets: { ...s.presets, [presetId]: next } }));
      return true;
    } catch (e) {
      if (e instanceof ActionError) {
        get().showToast(e.message);
        return false;
      }
      throw e;
    }
  },

  addPreset(p) {
    const id = get().presets[p.id] ? newPresetId() : p.id;
    set((s) => ({ presets: { ...s.presets, [id]: { ...p, id } } }));
    return id;
  },

  deletePreset(id) {
    try {
      checkDeletePreset(get().presets, get().workflow, id);
    } catch (e) {
      if (e instanceof ActionError) return get().showToast(e.message), false;
      throw e;
    }
    set((s) => {
      const { [id]: _gone, ...rest } = s.presets;
      return { presets: rest };
    });
    return true;
  },

  applyWorkflow(action) {
    const w = get().workflow;
    if (!w) return false;
    try {
      const next = action(w);
      if (next !== w) set({ workflow: next });
      return true;
    } catch (e) {
      if (e instanceof ActionError) {
        get().showToast(e.message);
        return false;
      }
      throw e;
    }
  },

  showToast(message) {
    set({ toast: { message, at: Date.now() } });
  },
}));
