// Inspector panel for image layers.
import { Image as ImageIconLucide } from "lucide-react";
import { cn } from "@/lib/utils";
import { Field, Section, Segmented } from "../../ui/kit/fields";
import type { LayerInspectorProps } from "../../ui/layerUi";
import type { ImagePlan } from "./core";
import type { ImageLayer, ImageStyle } from "./schema";

export const ImageIcon = ImageIconLucide;

const STOPS = [0, 0.5, 1] as const;

export function ImageInspector({ layer, plan, onCommit }: LayerInspectorProps<ImageLayer, Partial<ImageStyle>>) {
  const s = layer.style;
  const ip = plan as ImagePlan | undefined;
  return (
    <Section title="Image">
      <Field
        label="Fit"
        hint={s.objectFit === "contain" ? "Whole image visible inside the box" : "Box filled; edges may be cropped"}
      >
        <Segmented
          value={s.objectFit}
          onChange={(v) => onCommit({ objectFit: v })}
          options={[
            { value: "contain", label: "Contain", title: "Contain" },
            { value: "cover", label: "Cover", title: "Cover" },
          ]}
        />
      </Field>
      <Field label="Position">
        <div className="grid w-fit grid-cols-3 gap-0.5 rounded-md border p-0.5" role="radiogroup" aria-label="Image position">
          {STOPS.flatMap((y) =>
            STOPS.map((x) => {
              const on = s.objectPosition.x === x && s.objectPosition.y === y;
              return (
                <button
                  key={`${x}-${y}`}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  title={`${["Left", "Center", "Right"][x * 2]} / ${["top", "middle", "bottom"][y * 2]}`}
                  onClick={() => onCommit({ objectPosition: { x, y } })}
                  className={cn("grid size-6 place-items-center rounded", on ? "bg-primary" : "hover:bg-muted")}
                >
                  <span className={cn("size-1.5 rounded-full", on ? "bg-primary-foreground" : "bg-muted-foreground/50")} />
                </button>
              );
            }),
          )}
        </div>
      </Field>
      {ip && ip.type === "image" && (
        <p className="text-[11px] text-muted-foreground">
          Drawn at {Math.round(ip.scale * 100)}% ({Math.round(ip.dest.width)}×{Math.round(ip.dest.height)}px)
        </p>
      )}
    </Section>
  );
}
