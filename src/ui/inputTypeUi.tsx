// UI registry for input types (the React half of core/registry/inputTypes.ts):
// how a type looks on the canvas (icon, wire color) and how its value is edited inside an input node.
// Adding an input type = one entry here + one in the core registry.
import { ImageIcon, Type, Upload, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { isAssetValue, type AssetRef, type InputType, type Value } from "../core/schema/common";
import { useApp } from "../state/app";
import { addAsset, assetName, assetSource } from "../storage/assets";

export interface ValueEditorProps {
  value: Value | null;
  onChange(v: Value | null): void;
}

export interface InputTypeUi {
  label: string;
  icon: LucideIcon;
  /** Wire and port color on the canvas. */
  color: string;
  ValueEditor(props: ValueEditorProps): ReactNode;
}

export const inputTypeUi: Record<InputType, InputTypeUi> = {
  text: { label: "Text", icon: Type, color: "#d97706", ValueEditor: TextValue },
  image: { label: "Image", icon: ImageIcon, color: "#0284c7", ValueEditor: ImageValue },
};

function TextValue({ value, onChange }: ValueEditorProps) {
  return (
    <textarea
      className="nodrag nowheel block h-16 w-full resize-none rounded border bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
      placeholder="Empty (counts as missing)"
      value={typeof value === "string" ? value : ""}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

const IMAGE_FILE = /\.(png|jpe?g|webp)$/i;

function ImageValue({ value, onChange }: ValueEditorProps) {
  const ref = value && isAssetValue(value) ? value.asset : undefined;
  const url = useAssetUrl(ref);
  const demoImages = useApp((s) => s.files).filter((f) => IMAGE_FILE.test(f.path));
  const current = demoImages.find((f) => f.ref === ref);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    const asset = await addAsset(new Uint8Array(await file.arrayBuffer()), file.name, { save: true });
    onChange({ asset });
  };

  return (
    <div className="space-y-1.5">
      <div className="grid h-24 place-items-center overflow-hidden rounded border bg-[repeating-conic-gradient(#f1f1f1_0_25%,#fff_0_50%)] bg-[length:12px_12px]">
        {url ? <img src={url} alt="" className="max-h-24 max-w-full object-contain" /> : <span className="text-[11px] text-muted-foreground">No image</span>}
      </div>
      <div className="flex gap-1">
        <select
          aria-label="Demo image"
          className="nodrag h-6 min-w-0 flex-1 rounded border bg-background px-1 text-[11px]"
          value={current?.ref ?? ""}
          onChange={(e) => onChange(e.target.value ? { asset: e.target.value as AssetRef } : null)}
        >
          <option value="">{ref && !current ? (assetName(ref) ?? "Uploaded file") : "— none —"}</option>
          {demoImages.map((f) => (
            <option key={f.path} value={f.ref}>
              {f.path.split("/").pop()}
            </option>
          ))}
        </select>
        <label className="nodrag flex h-6 cursor-pointer items-center gap-1 rounded border bg-background px-1.5 text-[11px] hover:bg-muted" title="Use your own PNG, JPEG or WebP">
          <Upload className="size-3" /> File
          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
        </label>
      </div>
    </div>
  );
}

/** Object URL for an asset's bytes (display only: the renderer decodes the same bytes itself). */
export function useAssetUrl(ref: AssetRef | undefined) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const bytes = ref && assetSource.get(ref);
    if (!bytes) return setUrl(undefined);
    const u = URL.createObjectURL(new Blob([bytes as BlobPart]));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [ref]);
  return url;
}
