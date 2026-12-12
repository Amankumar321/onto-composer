// The live preview: shows the exact pixel buffer the worker rendered (the same buffer Export encodes),
// with an overlay of layer boxes for selecting, moving and resizing (react-moveable).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Moveable from "react-moveable";
import type { Issue } from "../../core/render/issues";
import type { Box } from "../../core/schema/common";
import type { Preset } from "../../core/schema/preset";
import { cn } from "@/lib/utils";
import { useSession } from "../../state/session";

interface Props {
  preset: Preset; // preset + draft (what is being rendered)
  onDraftBox(layerId: string, box: Box): void;
  onCommitBox(layerId: string, box: Box): void;
}

export function Preview({ preset, onDraftBox, onCommitBox }: Props) {
  const { rendered, renderError, selectedLayerId, select, zoom } = useSession();
  const { width: W, height: H } = preset.artboard;
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [avail, setAvail] = useState({ w: 800, h: 600 });
  const [shift, setShift] = useState(false);
  const boxRefs = useRef(new Map<string, HTMLDivElement>());
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const moveableRef = useRef<Moveable>(null);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setAvail({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit: whole artboard visible. 100%: one artboard pixel = one device pixel.
  const scale = zoom === "fit" ? Math.min((avail.w - 48) / W, (avail.h - 48) / H, 4) : 1 / (window.devicePixelRatio || 1);

  // Paint the exact rendered buffer.
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !rendered || rendered.width !== c.width || rendered.height !== c.height) return;
    c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(rendered.pixels), rendered.width, rendered.height), 0, 0);
  }, [rendered]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => e.key === "Shift" && setShift(true);
    const up = (e: KeyboardEvent) => e.key === "Shift" && setShift(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  useLayoutEffect(() => {
    setTarget(selectedLayerId ? (boxRefs.current.get(selectedLayerId) ?? null) : null);
  }, [selectedLayerId, preset]);

  // Re-sync handles to the box after any change, but never mid-gesture (that fights the gesture).
  const gesture = useRef(false);
  useEffect(() => {
    if (!gesture.current) moveableRef.current?.updateRect();
  }, [preset, scale]);


  const severityByLayer = useMemo(() => {
    const m = new Map<string, Issue["severity"]>();
    for (const i of rendered?.issues ?? []) if (i.layerId && m.get(i.layerId) !== "error") m.set(i.layerId, i.severity);
    return m;
  }, [rendered]);

  const selected = preset.layers.find((l) => l.id === selectedLayerId);
  const live = useRef<Box | null>(null);
  const toBox = (left: number, top: number, width: number, height: number): Box => ({
    x: Math.round(left / scale),
    y: Math.round(top / scale),
    width: Math.max(1, Math.round(width / scale)),
    height: Math.max(1, Math.round(height / scale)),
  });

  return (
    <div ref={wrapRef} className={cn("relative h-full w-full", zoom === "fit" ? "overflow-hidden" : "overflow-auto")} onPointerDown={(e) => {
        // Boxes stop propagation; anything else that isn't a Moveable handle deselects.
        if (!(e.target as Element).closest(".moveable-control-box")) select(null);
      }}>
      <div className="grid min-h-full min-w-full place-items-center p-6">
        <div className="relative shadow-xl ring-1 ring-black/10" style={{ width: W * scale, height: H * scale }}>
          <div className="absolute inset-0 bg-[conic-gradient(#e5e5e5_25%,#fff_0_50%,#e5e5e5_0_75%,#fff_0)] bg-[length:16px_16px]" />
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            className="absolute inset-0"
            style={{ width: W * scale, height: H * scale, imageRendering: zoom === "100" ? "pixelated" : "auto" }}
          />
          {/* Overlay: one box per layer, front-most last so it gets the click. */}
          <div className="absolute inset-0">
            {preset.layers.map((l) => {
              const sev = severityByLayer.get(l.id);
              const isSel = l.id === selectedLayerId;
              return (
                <div
                  key={l.id}
                  ref={(el) => {
                    if (el) boxRefs.current.set(l.id, el);
                    else boxRefs.current.delete(l.id);
                  }}
                  data-layer={l.id}
                  title={l.name}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (!isSel) select(l.id);
                  }}
                  className={cn(
                    "absolute box-border",
                    !l.visible && !isSel && "pointer-events-none",
                    !isSel && "hover:outline hover:outline-1 hover:outline-sky-500/70",
                    sev === "error" && "outline-2 outline-red-500 outline-dashed",
                    sev === "warning" && "outline-2 outline-amber-500 outline-dashed",
                  )}
                  style={{ left: l.box.x * scale, top: l.box.y * scale, width: l.box.width * scale, height: l.box.height * scale }}
                />
              );
            })}
          </div>
          {selected && target && (
            <Moveable
              ref={moveableRef}
              target={target}
              draggable
              resizable
              keepRatio={shift}
              origin={false}
              throttleDrag={0}
              throttleResize={0}
              renderDirections={["nw", "n", "ne", "w", "e", "sw", "s", "se"]}
              onDragStart={() => {
                gesture.current = true;
                live.current = null;
              }}
              onDrag={({ target, left, top, width, height }) => {
                target.style.left = `${left}px`;
                target.style.top = `${top}px`;
                live.current = toBox(left, top, width, height);
                onDraftBox(selected.id, live.current);
              }}
              onDragEnd={() => {
                gesture.current = false;
                if (live.current) onCommitBox(selected.id, live.current);
              }}
              onResizeStart={() => {
                gesture.current = true;
                live.current = null;
              }}
              onResize={({ target, width, height, drag }) => {
                Object.assign(target.style, { left: `${drag.left}px`, top: `${drag.top}px`, width: `${width}px`, height: `${height}px` });
                live.current = toBox(drag.left, drag.top, width, height);
                onDraftBox(selected.id, live.current);
              }}
              onResizeEnd={() => {
                gesture.current = false;
                if (live.current) onCommitBox(selected.id, live.current);
              }}
            />
          )}
        </div>
      </div>
      {!rendered && !renderError && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted-foreground">Loading renderer…</div>
      )}
      {renderError && <div className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded bg-red-600 px-3 py-1 text-xs text-white">{renderError}</div>}
    </div>
  );
}
