// The Workflow: input nodes → Composer → Output. Our own saved shape; React Flow only draws it (adapter in ui/workflow).
// Wires carry values, not layout: the preset stays the only place that knows where things go.
import { z } from "zod";
import { InputType, Value } from "./common";

export const WORKFLOW_SCHEMA_VERSION = 1;

const Position = z.object({ x: z.number(), y: z.number() }).strict();
const nodeBase = { id: z.string().min(1), position: Position };

/** One generic input node for every input type (the type comes from the input-type registry). */
export const InputNode = z
  .object({ ...nodeBase, type: z.literal("input"), data: z.object({ inputType: InputType, name: z.string(), value: Value.nullable() }).strict() })
  .strict();
export const ComposerNode = z.object({ ...nodeBase, type: z.literal("composer"), data: z.object({ presetId: z.string().min(1) }).strict() }).strict();
export const OutputNode = z.object({ ...nodeBase, type: z.literal("output"), data: z.object({}).strict() }).strict();

export const WorkflowNode = z.discriminatedUnion("type", [InputNode, ComposerNode, OutputNode]);
export type WorkflowNode = z.infer<typeof WorkflowNode>;
export type InputNode = z.infer<typeof InputNode>;
export type ComposerNode = z.infer<typeof ComposerNode>;

/** port = a preset input key on a Composer, or "image" on an Output. */
export const Edge = z.object({ id: z.string().min(1), from: z.object({ node: z.string() }).strict(), to: z.object({ node: z.string(), port: z.string() }).strict() }).strict();
export type Edge = z.infer<typeof Edge>;

export const OUTPUT_PORT = "image";

export const Workflow = z
  .object({ schemaVersion: z.literal(WORKFLOW_SCHEMA_VERSION), id: z.string().min(1), name: z.string(), nodes: z.array(WorkflowNode), edges: z.array(Edge) })
  .strict()
  .superRefine((w, ctx) => {
    const ids = new Set<string>();
    for (const n of w.nodes) {
      if (ids.has(n.id)) ctx.addIssue({ code: "custom", message: `Duplicate node id "${n.id}"`, path: ["nodes"] });
      ids.add(n.id);
    }
    const ports = new Set<string>();
    for (const e of w.edges) {
      if (!ids.has(e.from.node) || !ids.has(e.to.node)) ctx.addIssue({ code: "custom", message: `Wire ${e.id} points to a missing node`, path: ["edges"] });
      const port = `${e.to.node}/${e.to.port}`;
      if (ports.has(port)) ctx.addIssue({ code: "custom", message: `Two wires into ${port}`, path: ["edges"] });
      ports.add(port);
    }
  });
export type Workflow = z.infer<typeof Workflow>;
