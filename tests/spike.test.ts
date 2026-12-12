import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import CanvasKitInit from "canvaskit-wasm";
import { describe, expect, it } from "vitest";
import { renderSpike, sha256Hex } from "../src/core/render/spike";
import { SPIKE_GOLDEN } from "../src/core/render/spikeGolden";

const require = createRequire(import.meta.url);

async function loadNode() {
  const wasm = require.resolve("canvaskit-wasm/bin/canvaskit.wasm");
  return CanvasKitInit({ locateFile: () => wasm });
}

describe("skia spike", () => {
  it("renders the same pixels twice and reports the hash", async () => {
    const ck = await loadNode();
    const font = new Uint8Array(readFileSync("public/demo/fonts/Inter_400Regular.ttf"));
    const a = renderSpike(ck, font);
    const b = renderSpike(ck, font);
    const ha = await sha256Hex(a.pixels);
    expect(await sha256Hex(b.pixels)).toBe(ha);
    expect(ha).toBe(SPIKE_GOLDEN);
    expect(a.missingGlyphs).toBe(true);
    console.log("SPIKE_HASH", ha);
    if (process.env.SPIKE_OUT) writeFileSync(process.env.SPIKE_OUT, a.png);
  });
});
