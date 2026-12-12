// The workflow canvas. Adapter between our saved Workflow and React Flow:
// React Flow holds only view state (selection, measured size, position while dragging);
// every real change goes through a named workflow action, and the canvas re-syncs from the store.
import "@xyflow/react/dist/style.css";
import { Background, Controls, Panel, ReactFlow, type Connection, type Edge as RfEdge, type Node as RfNode, type NodeTypes } from "@xyflow/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { addInput } from "../../core/actions/presetActions";
import type { InputType } from "../../core/schema/common";
import type { Workflow } from "../../core/schema/workflow";
import * as W from "../../core/workflow/actions";
import { deadEdges, wireProblem } from "../../core/workflow/evaluate";
import { useApp } from "../../state/app";
import { inputTypeUi } from "../inputTypeUi";
import { ComposerNodeView, InputNodeView, NEW_INPUT_PORT, OutputNodeView } from "./nodes";

// Prefixed: React Flow ships built-in "input"/"output" node types whose CSS fixes their width at 150px.
const RF_TYPE = { input: "wf_input", composer: "wf_composer", output: "wf_output" } as const;
const nodeTypes: NodeTypes = { [RF_TYPE.input]: InputNodeView, [RF_TYPE.composer]: ComposerNodeView, [RF_TYPE.output]: OutputNodeView };
const DEAD = "#dc2626";

function toRfNodes(wf: Workflow, prev: RfNode[]): RfNode[] {
  return wf.nodes.map((n) => {
    const old = prev.find((p) => p.id === n.id);
    return { ...old, id: n.id, type: RF_TYPE[n.type], position: n.position, data: {}, deletable: n.type === "input" };
  });
}

export function WorkflowPage() {
  const workflow = useApp((s) => s.workflow)!;
  const presets = useApp((s) => s.presets);
  const { apply, applyWorkflow, showToast } = useApp.getState();

  const [nodes, setNodes] = useState<RfNode[]>(() => toRfNodes(workflow, []));
  useEffect(() => setNodes((prev) => toRfNodes(workflow, prev)), [workflow]);

  const dead = useMemo(() => deadEdges(workflow, presets), [workflow, presets]);
  const [selectedEdges, setSelectedEdges] = useState<Set<string>>(new Set());
  const edges: RfEdge[] = useMemo(
    () =>
      workflow.edges.map((e) => {
        const src = workflow.nodes.find((n) => n.id === e.from.node);
        const color = dead.has(e.id) ? DEAD : src?.type === "input" ? inputTypeUi[src.data.inputType].color : "#18181b";
        const why = dead.get(e.id);
        return {
          id: e.id,
          source: e.from.node,
          target: e.to.node,
          targetHandle: e.to.port,
          selected: selectedEdges.has(e.id),
          style: { stroke: color, strokeWidth: 2, ...(why ? { strokeDasharray: "6 4" } : {}) },
          ...(why ? { label: why, labelStyle: { fill: DEAD, fontSize: 10 }, labelBgStyle: { fill: "#fef2f2" } } : {}),
        };
      }),
    [workflow, dead, selectedEdges],
  );

  const isValidConnection = useCallback(
    (c: RfEdge | Connection) => {
      const wf = useApp.getState().workflow!;
      const src = wf.nodes.find((n) => n.id === c.source);
      if (c.targetHandle === NEW_INPUT_PORT) return src?.type === "input";
      return wireProblem(wf, useApp.getState().presets, c.source, c.target, c.targetHandle ?? "") === null;
    },
    [],
  );

  const onConnect = useCallback((c: Connection) => {
    const wf = useApp.getState().workflow;
    let port = c.targetHandle ?? "";
    if (port === NEW_INPUT_PORT) {
      // Wire dropped on "+ new input": add a preset input of the node's type, named after the node, then wire it.
      const src = wf!.nodes.find((n) => n.id === c.source);
      const composer = wf!.nodes.find((n) => n.id === c.target);
      if (src?.type !== "input" || composer?.type !== "composer") return;
      let key = "";
      const ok = apply(composer.data.presetId, (p) => {
        const r = addInput(p, src.data.inputType, src.data.name || inputTypeUi[src.data.inputType].label);
        key = r.key;
        return r.preset;
      });
      if (!ok) return;
      port = key;
      showToast(`Added input "${src.data.name}" to the preset. Show it with a layer in the editor.`);
    }
    applyWorkflow((w) => W.connect(w, useApp.getState().presets, c.source, c.target, port));
  }, [apply, applyWorkflow, showToast]);

  const addNode = (type: InputType) => {
    const inputs = workflow.nodes.filter((n) => n.type === "input");
    const y = inputs.length ? Math.max(...inputs.map((n) => n.position.y)) + 170 : 0;
    const name = `${inputTypeUi[type].label} ${inputs.filter((n) => n.type === "input" && n.data.inputType === type).length + 1}`;
    applyWorkflow((w) => W.addInputNode(w, type, name, type === "text" ? "" : null, { x: 0, y }).workflow);
  };

  return (
    <div className="grid h-screen grid-rows-[48px_1fr]">
      <header className="flex items-center gap-2 border-b bg-background px-4 text-xs">
        <span className="mr-2 text-sm font-medium">{workflow.name}</span>
        {(Object.keys(inputTypeUi) as InputType[]).map((t) => {
          const ui = inputTypeUi[t];
          return (
            <Button key={t} size="sm" variant="outline" onClick={() => addNode(t)} title={`Add a ${ui.label.toLowerCase()} input node`}>
              + <ui.icon className="size-3.5" style={{ color: ui.color }} /> {ui.label}
            </Button>
          );
        })}
        <span className="ml-auto text-muted-foreground">Saved in this browser</span>
        <Button
          size="sm"
          variant="ghost"
          title="Throw away your presets and workflow and start again from the demo"
          onClick={() => window.confirm("Reset presets and workflow to the demo? Your changes will be lost.") && useApp.getState().resetToDemo()}
        >
          Reset to demo
        </Button>
      </header>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={(changes) => setNodes((n) => changes.applyTo(n))}
        onEdgesChange={(changes) => {
          const sel = new Set(selectedEdges);
          for (const ch of changes.getByType("select")) ch.selected ? sel.add(ch.id) : sel.delete(ch.id);
          setSelectedEdges(sel);
        }}
        onNodeDragStop={(_, __, dragged) => applyWorkflow((w) => dragged.reduce((acc, n) => W.moveNode(acc, n.id, n.position), w))}
        onDelete={({ nodes: ns, edges: es }) =>
          applyWorkflow((w) => {
            let next = es.reduce((acc, e) => W.disconnect(acc, e.id), w);
            for (const n of ns) if (next.nodes.some((x) => x.id === n.id)) next = W.removeNode(next, n.id);
            return next;
          })
        }
        deleteKeyCode={["Backspace", "Delete"]}
        isValidConnection={isValidConnection}
        onConnect={onConnect}
        fitView
        fitViewOptions={{ padding: 0.08, maxZoom: 0.85 }}
        minZoom={0.3}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={20} />
        <Controls showInteractive={false} />
        <Panel position="bottom-center" className="text-[11px] text-muted-foreground">
          Drag from an input's dot to a Composer port · Drop on “+ new input” to add a port · Select a wire and press Delete to remove it
        </Panel>
      </ReactFlow>
    </div>
  );
}
