// Named pure actions on the workflow, like the preset actions: (workflow, args) → new workflow, or ActionError.
import { produce } from "immer";
import { ActionError } from "../actions/presetActions";
import type { InputType, Value } from "../schema/common";
import type { Preset } from "../schema/preset";
import type { Workflow } from "../schema/workflow";
import { wireProblem } from "./evaluate";

const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
type Pos = { x: number; y: number };

export function addInputNode(wf: Workflow, inputType: InputType, name: string, value: Value | null, position: Pos, id = newId("node")) {
  return { workflow: produce(wf, (d) => void d.nodes.push({ id, type: "input", position, data: { inputType, name, value } })), nodeId: id };
}

export const moveNode = (wf: Workflow, id: string, position: Pos) =>
  produce(wf, (d) => {
    const n = d.nodes.find((x) => x.id === id);
    if (!n) throw new ActionError(`No node ${id}`);
    n.position = { x: Math.round(position.x), y: Math.round(position.y) };
  });

export const setInputValue = (wf: Workflow, id: string, value: Value | null) =>
  produce(wf, (d) => {
    const n = d.nodes.find((x) => x.id === id);
    if (n?.type !== "input") throw new ActionError(`No input node ${id}`);
    n.data.value = value;
  });

export const renameInputNode = (wf: Workflow, id: string, name: string) =>
  produce(wf, (d) => {
    const n = d.nodes.find((x) => x.id === id);
    if (n?.type !== "input") throw new ActionError(`No input node ${id}`);
    n.data.name = name;
  });

/** Removes an input node and its wires. Composer and Output stay (the canvas is always input → Composer → Output). */
export const removeNode = (wf: Workflow, id: string) =>
  produce(wf, (d) => {
    const n = d.nodes.find((x) => x.id === id);
    if (n?.type !== "input") throw new ActionError("Only input nodes can be removed");
    d.nodes = d.nodes.filter((x) => x.id !== id);
    d.edges = d.edges.filter((e) => e.from.node !== id && e.to.node !== id);
  });

/** Wires a node into a port. Types must match. A port takes one wire: a new wire replaces the old one. */
export function connect(wf: Workflow, presets: Record<string, Preset>, from: string, to: string, port: string, id = newId("edge")): Workflow {
  const why = wireProblem(wf, presets, from, to, port);
  if (why) throw new ActionError(why);
  return produce(wf, (d) => {
    d.edges = d.edges.filter((e) => !(e.to.node === to && e.to.port === port));
    d.edges.push({ id, from: { node: from }, to: { node: to, port } });
  });
}

export const disconnect = (wf: Workflow, edgeId: string) => produce(wf, (d) => void (d.edges = d.edges.filter((e) => e.id !== edgeId)));

/** Points a Composer at another preset. Wires stay; ones the new preset can't take turn red (dead). */
export const setComposerPreset = (wf: Workflow, presets: Record<string, Preset>, id: string, presetId: string) =>
  produce(wf, (d) => {
    const n = d.nodes.find((x) => x.id === id);
    if (n?.type !== "composer") throw new ActionError(`No composer ${id}`);
    if (!presets[presetId]) throw new ActionError(`No preset ${presetId}`);
    n.data.presetId = presetId;
  });
