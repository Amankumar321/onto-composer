// Generates the demo backdrops (paper-toned gradients + seeded grain) with Skia.
// Deterministic: same script → same bytes. Run: node scripts/make-backdrops.mjs
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const CanvasKitInit = require("canvaskit-wasm");
const ck = await CanvasKitInit({ locateFile: () => require.resolve("canvaskit-wasm/bin/canvaskit.wasm") });

const SIZE = 1080;
const palettes = {
  cream: [[248, 240, 226], [232, 214, 188]],
  sage: [[233, 238, 226], [196, 210, 188]],
  rose: [[247, 232, 228], [222, 190, 184]],
};

function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let seed = 1;
for (const [name, [light, dark]] of Object.entries(palettes)) {
  const s = ck.MakeSurface(SIZE, SIZE);
  const c = s.getCanvas();
  const p = new ck.Paint();
  p.setShader(ck.Shader.MakeRadialGradient([SIZE * 0.35, SIZE * 0.3], SIZE * 0.95, [ck.Color(...light), ck.Color(...dark)], null, ck.TileMode.Clamp));
  c.drawPaint(p);
  // grain: small translucent dots from a seeded PRNG
  const rand = mulberry32(seed++);
  const dot = new ck.Paint();
  for (let i = 0; i < 60000; i++) {
    const v = rand() < 0.5 ? 0 : 255;
    dot.setColor(ck.Color(v, v, v, 0.035));
    c.drawRect(ck.XYWHRect(Math.floor(rand() * SIZE), Math.floor(rand() * SIZE), 2, 2), dot);
  }
  const img = s.makeImageSnapshot();
  writeFileSync(`public/demo/backdrops/${name}.png`, img.encodeToBytes(ck.ImageFormat.PNG, 100));
  img.delete(); p.delete(); dot.delete(); s.delete();
}
console.log("backdrops written");
