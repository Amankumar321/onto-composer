// Document state: presets (saved; the only thing undo will touch later) + the demo input sets.
// Every preset change goes through a named action via `apply` — the UI never edits a preset directly.
import { create } from "zustand";
import { ActionError } from "../core/actions/presetActions";
import { fromCsv, type PickedFile } from "../core/csv/fromCsv";
import type { InputSet, Preset } from "../core/schema/preset";
import { demoPreset } from "../demo/demoPreset";
import { loadDemoAssets } from "../storage/assets";

interface AppState {
  status: "loading" | "ready" | "error";
  error?: string;
  presets: Record<string, Preset>;
  /** Sample input sets to preview with (the demo CSV rows). */
  inputSets: InputSet[];
  files: PickedFile[];
  toast: { message: string; at: number } | null;
  init(): Promise<void>;
  /** Runs one named action on a preset. Rule violations become a toast, never a crash. */
  apply(presetId: string, action: (p: Preset) => Preset): boolean;
  showToast(message: string): void;
}

export const useApp = create<AppState>()((set, get) => ({
  status: "loading",
  presets: {},
  inputSets: [],
  files: [],
  toast: null,

  async init() {
    if (get().status === "ready") return;
    try {
      const { manifest, files, csv } = await loadDemoAssets();
      const preset = demoPreset(manifest);
      const parsed = fromCsv(csv, preset, files);
      set({
        status: "ready",
        presets: { [preset.id]: preset },
        inputSets: parsed.ok ? parsed.rows.map((r) => r.set) : [],
        files,
      });
    } catch (e) {
      set({ status: "error", error: e instanceof Error ? e.message : String(e) });
    }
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

  showToast(message) {
    set({ toast: { message, at: Date.now() } });
  },
}));
