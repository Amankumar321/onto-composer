// First visit: one input node per preset input (filled from a demo row), all wired to the Composer, then the Output.
import type { InputSet, Preset } from "../core/schema/preset";
import { OUTPUT_PORT, WORKFLOW_SCHEMA_VERSION, type Workflow } from "../core/schema/workflow";

export function demoWorkflow(preset: Preset, row: InputSet): Workflow {
  const rowH = 150;
  const inputs = preset.inputs.map((input, i) => ({
    id: `node_${input.key}`,
    type: "input" as const,
    position: { x: 0, y: i * rowH },
    data: { inputType: input.type, name: input.name, value: row.values[input.key] ?? null },
  }));
  const midY = ((preset.inputs.length - 1) * rowH) / 2;
  return {
    schemaVersion: WORKFLOW_SCHEMA_VERSION,
    id: "workflow_demo",
    name: "Vintage market listing",
    nodes: [
      ...inputs,
      { id: "node_composer", type: "composer", position: { x: 380, y: midY - 60 }, data: { presetId: preset.id } },
      { id: "node_output", type: "output", position: { x: 760, y: midY - 60 }, data: {} },
    ],
    edges: [
      ...preset.inputs.map((input) => ({ id: `edge_${input.key}`, from: { node: `node_${input.key}` }, to: { node: "node_composer", port: input.key } })),
      { id: "edge_output", from: { node: "node_composer" }, to: { node: "node_output", port: OUTPUT_PORT } },
    ],
  };
}
