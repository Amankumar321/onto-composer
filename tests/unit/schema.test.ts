import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { SKIA_VERSION } from "../../src/core/render/render";
import { loadPreset, loadVersioned } from "../../src/core/schema/load";
import type { Preset } from "../../src/core/schema/preset";
import { makeFixture } from "../fixtures/preset";
import { loadCk } from "../helpers";

let preset: Preset;
beforeAll(async () => {
  preset = makeFixture(await loadCk()).preset;
});

describe("preset schema", () => {
  it("accepts the fixture and round-trips through JSON", () => {
    const r = loadPreset(JSON.stringify(preset));
    expect(r).toEqual({ ok: true, value: preset });
  });

  it("rejects duplicate input keys and layer ids", () => {
    const dupKey = { ...preset, inputs: [...preset.inputs, preset.inputs[0]] };
    expect(loadPreset(dupKey)).toMatchObject({ ok: false, error: expect.stringContaining("duplicate input key") });
    const dupLayer = { ...preset, layers: [...preset.layers, preset.layers[0]] };
    expect(loadPreset(dupLayer)).toMatchObject({ ok: false, error: expect.stringContaining("duplicate layer id") });
  });

  it("rejects bad keys, bad asset refs, minFontSize > fontSize, unknown fields", () => {
    const badKey = { ...preset, inputs: [{ ...preset.inputs[0], key: "Product Image" }] };
    expect(loadPreset(badKey).ok).toBe(false);
    const badRef = { ...preset, fonts: [{ ...preset.fonts[0], asset: "sha256:xyz" }] };
    expect(loadPreset(badRef).ok).toBe(false);
    const badMin = {
      ...preset,
      layers: preset.layers.map((l) => (l.type === "text" ? { ...l, style: { ...l.style, minFontSize: 999 } } : l)),
    };
    expect(loadPreset(badMin).ok).toBe(false);
    expect(loadPreset({ ...preset, extra: 1 }).ok).toBe(false);
  });

  it("refuses a file from a newer app, with a clear message", () => {
    expect(loadPreset({ ...preset, schemaVersion: 2 })).toMatchObject({ ok: false, error: expect.stringContaining("newer version") });
  });

  it("migrates old versions step by step, then validates", () => {
    const Doc = z.object({ schemaVersion: z.literal(3), a: z.number(), trim: z.boolean() });
    const migrations = {
      1: (d: Record<string, unknown>) => ({ ...d, a: 1 }),
      2: (d: Record<string, unknown>) => ({ ...d, trim: false }), // new field = old behaviour
    };
    expect(loadVersioned({ schemaVersion: 1 }, 3, migrations, Doc, "doc")).toEqual({
      ok: true,
      value: { schemaVersion: 3, a: 1, trim: false },
      migratedFrom: 1,
    });
  });

  it("pins the exact Skia version the engine stamp reports", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    expect(pkg.dependencies["canvaskit-wasm"]).toBe(SKIA_VERSION);
  });
});
