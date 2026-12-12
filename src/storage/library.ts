// The user's presets and workflow, saved to localStorage on every change (debounced): a preset is always saved.
// Loading goes through the same versioned load pipeline as an imported file (migrate → validate),
// so a stored document from an older app version is upgraded, and a broken one is dropped with a message.
import { loadPreset, loadWorkflow } from "../core/schema/load";
import type { Preset } from "../core/schema/preset";
import type { Workflow } from "../core/schema/workflow";

const KEY = "onto-composer:library";

export interface Library {
  presets: Record<string, Preset>;
  workflow: Workflow | null;
}

/** null = nothing saved yet (first visit → seed the demo). */
export function loadLibrary(): { library: Library; problems: string[] } | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  const problems: string[] = [];
  let doc: { presets?: unknown[]; workflow?: unknown };
  try {
    doc = JSON.parse(raw);
  } catch {
    return { library: { presets: {}, workflow: null }, problems: ["Saved work was unreadable and was reset."] };
  }
  const presets: Record<string, Preset> = {};
  for (const p of doc.presets ?? []) {
    const r = loadPreset(p);
    if (r.ok) presets[r.value.id] = r.value;
    else problems.push(r.error);
  }
  let workflow: Workflow | null = null;
  if (doc.workflow) {
    const r = loadWorkflow(doc.workflow);
    if (r.ok) workflow = r.value;
    else problems.push(r.error);
  }
  return { library: { presets, workflow }, problems };
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** Debounced save. Returns false (via onError) when storage is full or blocked. */
export function saveLibrary(lib: Library, onError: (message: string) => void) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ presets: Object.values(lib.presets), workflow: lib.workflow }));
    } catch {
      onError("Couldn't save your work in this browser (storage full or blocked).");
    }
  }, 300);
}

export function clearLibrary() {
  clearTimeout(timer);
  localStorage.removeItem(KEY);
}
