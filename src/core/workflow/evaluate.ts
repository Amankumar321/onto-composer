// Workflow → input set. Pure: no IO, no React. The canvas, the editor's "Preview with" and batch all use this.
// A wire is "dead" when the preset no longer has its port (or the port's type changed): it stays, shown red,
// and carries nothing until the user removes or rewires it (we never delete user wiring silently).
import type { InputSet, Preset } from "../schema/preset";
import { OUTPUT_PORT, type Edge, type Workflow, type WorkflowNode } from "../schema/workflow";

/** Why a wire may not exist, or null if it may. Used both before connecting and to find dead wires. */
export function wireProblem(wf: Workflow, presets: Record<string, Preset>, fromId: string, toId: string, port: string): string | null {
  const from = wf.nodes.find((n) => n.id === fromId);
  const to = wf.nodes.find((n) => n.id === toId);
  if (!from || !to) return "Missing node";
  if (to.type === "output") {
    if (port !== OUTPUT_PORT) return `Output has no port "${port}"`;
    return from.type === "composer" ? null : "Only a Composer can feed the Output";
  }
  if (to.type !== "composer") return "Wires go into a Composer or the Output";
  if (from.type !== "input") return "Only input nodes can feed a Composer";
  const preset = presets[to.data.presetId];
  if (!preset) return "The Composer's preset is missing";
  const input = preset.inputs.find((i) => i.key === port);
  if (!input) return `"${preset.name}" has no input "${port}" any more`;
  if (input.type !== from.data.inputType) return `"${input.name}" takes ${input.type}, not ${from.data.inputType}`;
  return null;
}

/** Every wire that can't carry a value right now, with the reason (shown red on the canvas). */
export function deadEdges(wf: Workflow, presets: Record<string, Preset>): Map<string, string> {
  const dead = new Map<string, string>();
  for (const e of wf.edges) {
    const why = wireProblem(wf, presets, e.from.node, e.to.node, e.to.port);
    if (why) dead.set(e.id, why);
  }
  return dead;
}

export const workflowSetId = (composerId: string) => `set_workflow_${composerId}`;

/** The values wired into one Composer, as an ordinary InputSet (unwired or empty ports are simply absent). */
export function composerInputSet(wf: Workflow, presets: Record<string, Preset>, composerId: string): InputSet {
  const values: InputSet["values"] = {};
  for (const e of liveEdgesInto(wf, presets, composerId)) {
    const src = wf.nodes.find((n) => n.id === e.from.node);
    if (src?.type === "input" && src.data.value !== null) values[e.to.port] = src.data.value;
  }
  return { id: workflowSetId(composerId), name: "workflow", values };
}

/** What an Output shows: the Composer wired into it (if any), its preset and input set. */
export function outputSource(wf: Workflow, presets: Record<string, Preset>, outputId: string) {
  const e = liveEdgesInto(wf, presets, outputId)[0];
  const composer = e && wf.nodes.find((n): n is Extract<WorkflowNode, { type: "composer" }> => n.id === e.from.node && n.type === "composer");
  const preset = composer && presets[composer.data.presetId];
  if (!composer || !preset) return null;
  return { composerId: composer.id, preset, inputSet: composerInputSet(wf, presets, composer.id) };
}

/** The first Composer using this preset (the editor's "Workflow inputs" option). */
export const composerFor = (wf: Workflow, presetId: string) =>
  wf.nodes.find((n): n is Extract<WorkflowNode, { type: "composer" }> => n.type === "composer" && n.data.presetId === presetId);

function liveEdgesInto(wf: Workflow, presets: Record<string, Preset>, nodeId: string): Edge[] {
  return wf.edges.filter((e) => e.to.node === nodeId && !wireProblem(wf, presets, e.from.node, e.to.node, e.to.port));
}
