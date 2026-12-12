import { useEffect, useRef, useState } from "react";
import type { WorkerResponse } from "../worker/render.worker";
import { SPIKE_GOLDEN } from "../core/render/spikeGolden";

type State = { status: "loading" } | { status: "error"; message: string } | Extract<WorkerResponse, { type: "spike" }>;

export function App() {
  const [state, setState] = useState<State>({ status: "loading" } as State);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const worker = new Worker(new URL("../worker/render.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      if (e.data.type === "error") setState({ status: "error", message: e.data.message });
      else setState(e.data);
    };
    worker.postMessage({ type: "spike" });
    return () => worker.terminate();
  }, []);

  useEffect(() => {
    if (!("pixels" in state) || !canvasRef.current) return;
    const { pixels, width, height } = state;
    const ctx = canvasRef.current.getContext("2d")!;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
  }, [state]);

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: 32, maxWidth: 720 }}>
      <h1 style={{ fontSize: 20 }}>Onto Composer: Skia check</h1>
      {"status" in state && state.status === "loading" && <p>Loading renderer…</p>}
      {"status" in state && state.status === "error" && <p style={{ color: "crimson" }}>Error: {state.message}</p>}
      {"pixels" in state && (
        <>
          <canvas ref={canvasRef} width={state.width} height={state.height} style={{ border: "1px solid #ddd" }} />
          <p>
            Browser hash: <code>{state.hash.slice(0, 16)}…</code> ({state.ms} ms)
            <br />
            Node CI hash: <code>{SPIKE_GOLDEN.slice(0, 16)}…</code>
            <br />
            <strong style={{ color: state.hash === SPIKE_GOLDEN ? "green" : "crimson" }}>
              {state.hash === SPIKE_GOLDEN ? "✓ identical pixels to Node" : "✗ pixels differ from Node"}
            </strong>
            <br />
            Missing-glyph check: {state.missingGlyphs ? "✓ detects emoji not in font" : "✗"}
          </p>
        </>
      )}
    </main>
  );
}
