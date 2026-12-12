// Preset library menu: save as copy, download / import JSON (layout as data), delete.
import { ChevronDown, Copy, FileDown, FileUp, Trash2 } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { slugify } from "../../core/csv/fromCsv";
import { copyPreset, newPresetId, presetAssets } from "../../core/library";
import { loadPreset } from "../../core/schema/load";
import type { Preset } from "../../core/schema/preset";
import { useApp } from "../../state/app";
import { hasAsset } from "../../storage/assets";
import { downloadBlob } from "../exportPng";

const openPreset = (id: string) => (window.location.hash = `#/presets/${encodeURIComponent(id)}`);

export function PresetMenu({ preset }: { preset: Preset }) {
  const file = useRef<HTMLInputElement>(null);
  const { addPreset, deletePreset, showToast } = useApp.getState();

  const saveAs = () => {
    const name = window.prompt("Name of the copy", `${preset.name} copy`);
    if (name === null) return;
    openPreset(addPreset(copyPreset(preset, newPresetId(), name || `${preset.name} copy`)));
    showToast(`Saved as "${name}". You are now editing the copy.`);
  };

  const download = () =>
    downloadBlob(new Blob([JSON.stringify(preset, null, 2)], { type: "application/json" }), `${slugify(preset.name) || "preset"}.preset.json`);

  const importFile = async (f: File | undefined) => {
    if (!f) return;
    const r = loadPreset(await f.text());
    if (!r.ok) return showToast(r.error);
    const id = addPreset(r.value);
    const missing = presetAssets(r.value).filter((ref) => !hasAsset(ref)).length;
    openPreset(id);
    showToast(
      missing
        ? `Imported "${r.value.name}". ${missing} file(s) it uses aren't in this browser; layers using them show an error.`
        : `Imported "${r.value.name}"${r.migratedFrom ? ` (upgraded from v${r.migratedFrom})` : ""}.`,
    );
  };

  const remove = () => {
    if (!window.confirm(`Delete the preset "${preset.name}"?`)) return;
    if (deletePreset(preset.id)) window.location.hash = "#/";
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="sm" aria-label="Preset menu" />}>
          Preset <ChevronDown className="size-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuItem onClick={saveAs}>
            <Copy /> Save as copy…
          </DropdownMenuItem>
          <DropdownMenuItem onClick={download}>
            <FileDown /> Download JSON
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => file.current?.click()}>
            <FileUp /> Import JSON…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={remove}>
            <Trash2 /> Delete preset
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void importFile(e.target.files?.[0]).finally(() => (e.target.value = ""))} />
    </>
  );
}
