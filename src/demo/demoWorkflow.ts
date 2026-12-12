// First visit: one input node per preset input (filled from a demo row), all wired to the Composer, then the Output.
import type { InputSet, Preset } from "../core/schema/preset";
import { OUTPUT_PORT, WORKFLOW_SCHEMA_VERSION, type Workflow } from "../core/schema/workflow";

export function demoWorkflow(preset: Preset, row: InputSet): Workflow {
  const height = { image: 235, text: 160 }; // roughly each node's drawn height + a gap
  let y = 0;
  const inputs = preset.inputs.map((input) => {
    const node = { id: `node_${input.key}`, type: "input" as const, position: { x: 0, y }, data: { inputType: input.type, name: input.name, value: row.values[input.key] ?? null } };
    y += height[input.type];
    return node;
  });
  const midY = y / 2 - 200;
  return {
    schemaVersion: WORKFLOW_SCHEMA_VERSION,
    id: "workflow_demo",
    name: "Vintage market listing",
    nodes: [
      ...inputs,
      { id: "node_composer", type: "composer", position: { x: 340, y: midY }, data: { presetId: preset.id } },
      { id: "node_output", type: "output", position: { x: 680, y: midY }, data: {} },
    ],
    edges: [
      ...preset.inputs.map((input) => ({ id: `edge_${input.key}`, from: { node: `node_${input.key}` }, to: { node: "node_composer", port: input.key } })),
      { id: "edge_output", from: { node: "node_composer" }, to: { node: "node_output", port: OUTPUT_PORT } },
    ],
  };
}
