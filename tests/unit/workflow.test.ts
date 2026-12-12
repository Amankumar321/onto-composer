import { describe, expect, it } from "vitest";
import { ActionError, addInput, removeInput, removeLayer } from "../../src/core/actions/presetActions";
import { fromCsv } from "../../src/core/csv/fromCsv";
import { loadWorkflow } from "../../src/core/schema/load";
import * as W from "../../src/core/workflow/actions";
import { composerInputSet, deadEdges, outputSource } from "../../src/core/workflow/evaluate";
import { demoWorkflow } from "../../src/demo/demoWorkflow";
import { loadDemo } from "../demo";

const demo = loadDemo();
const preset = demo.preset;
const parsed = fromCsv(demo.csv, preset, demo.files);
if (!parsed.ok) throw new Error(parsed.error);
const bottle = parsed.rows.map((r) => r.set).find((s) => s.name === "bottle")!;
const presets = { [preset.id]: preset };
const wf0 = demoWorkflow(preset, bottle);

describe("workflow", () => {
  it("the seeded demo is a valid saved workflow", () => {
    const r = loadWorkflow(JSON.parse(JSON.stringify(wf0)));
    expect(r.ok, JSON.stringify(r)).toBe(true);
  });

  it("evaluates to exactly the row it was seeded from", () => {
    expect(composerInputSet(wf0, presets, "node_composer").values).toEqual(bottle.values);
    expect(outputSource(wf0, presets, "node_output")?.preset.id).toBe(preset.id);
  });

  it("refuses wires whose types don't match", () => {
    expect(() => W.connect(wf0, presets, "node_title", "node_composer", "product")).toThrow(ActionError);
    expect(() => W.connect(wf0, presets, "node_title", "node_output", "image")).toThrow(/Only a Composer/);
  });

  it("one wire per port: a new wire replaces the old one; a node may feed many ports", () => {
    let wf = W.connect(wf0, presets, "node_title", "node_composer", "tagline", "e_new");
    const into = wf.edges.filter((e) => e.to.port === "tagline");
    expect(into.map((e) => e.id)).toEqual(["e_new"]);
    const set = composerInputSet(wf, presets, "node_composer");
    expect(set.values.tagline).toBe(set.values.title);
    wf = W.disconnect(wf, "e_new");
    expect(composerInputSet(wf, presets, "node_composer").values.tagline).toBeUndefined();
  });

  it("a wire to a removed preset input turns dead (kept, red) and carries nothing", () => {
    const p2 = removeInput(removeLayer(preset, "layer_tagline"), "tagline");
    const ps = { [preset.id]: p2 };
    expect(deadEdges(wf0, ps).get("edge_tagline")).toMatch(/no input "tagline"/);
    expect(composerInputSet(wf0, ps, "node_composer").values.tagline).toBeUndefined();
    expect(wf0.edges.some((e) => e.id === "edge_tagline")).toBe(true);
  });

  it("an empty input node leaves the port out (the renderer's missing-value rules apply)", () => {
    const wf = W.setInputValue(wf0, "node_tagline", null);
    expect("tagline" in composerInputSet(wf, presets, "node_composer").values).toBe(false);
  });

  it("a new preset input can be wired from a new node", () => {
    const { preset: p2, key } = addInput(preset, "text", "Price");
    const ps = { [preset.id]: p2 };
    const { workflow, nodeId } = W.addInputNode(wf0, "text", "Price", "$12", { x: 0, y: 900 }, "node_price");
    const wf = W.connect(workflow, ps, nodeId, "node_composer", key);
    expect(composerInputSet(wf, ps, "node_composer").values[key]).toBe("$12");
    expect(W.removeNode(wf, nodeId).edges.some((e) => e.from.node === nodeId)).toBe(false);
  });

  it("refuses a file with two wires into one port", () => {
    const bad = { ...wf0, edges: [...wf0.edges, { id: "dup", from: { node: "node_title" }, to: { node: "node_composer", port: "title" } }] };
    expect(loadWorkflow(bad).ok).toBe(false);
  });
});
