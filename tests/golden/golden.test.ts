// Golden pixel tests: sha256 of the RGBA pixels must match the committed hashes.
// UPDATE_GOLDENS=1 pnpm test → rewrites hashes.json. GOLDEN_PNG_DIR=<dir> → also writes PNGs to look at.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { encodePng } from "../../src/core/render/png";
import { Renderer } from "../../src/core/render/render";
import type { CanvasKit } from "canvaskit-wasm";
import { fromCsv } from "../../src/core/csv/fromCsv";
import { canShip } from "../../src/core/render/issues";
import { inputSet, makeFixture, type Fixture } from "../fixtures/preset";
import { loadDemo } from "../demo";
import { loadCk, sha256 } from "../helpers";

const HASHES = "tests/golden/hashes.json";
const goldens: Record<string, string> = existsSync(HASHES) ? JSON.parse(readFileSync(HASHES, "utf8")) : {};
const update = process.env.UPDATE_GOLDENS === "1";
const pngDir = process.env.GOLDEN_PNG_DIR;

let ck: CanvasKit;
let fx: Fixture;
beforeAll(async () => {
  ck = await loadCk();
  fx = makeFixture(ck);
});

const cases = () => ({
  fits: inputSet("fits", { backdrop: { asset: fx.assets.backdrop }, product: { asset: fx.assets.tall }, title: "Summer Sale", tagline: "Up to 40% off" }),
  shrinks: inputSet("shrinks", { backdrop: { asset: fx.assets.backdrop }, product: { asset: fx.assets.wide }, title: "Summer Sale on every single sneaker", tagline: "Only this weekend" }),
  overflow: inputSet("overflow", { product: { asset: fx.assets.tall }, title: "An extraordinarily long promotional headline that keeps going far beyond what any box could hold" }),
  no_backdrop: inputSet("no_backdrop", { product: { asset: fx.assets.small }, title: "Tiny" }),
});

describe("golden pixels", () => {
  const names = ["fits", "shrinks", "overflow", "no_backdrop"] as const;
  const actual: Record<string, string> = {};

  for (const name of names) {
    it(name, async () => {
      const r = await new Renderer(ck, fx.store).render(fx.preset, cases()[name]);
      const hash = sha256(r.image.pixels);
      actual[name] = hash;
      if (pngDir) {
        mkdirSync(pngDir, { recursive: true });
        writeFileSync(`${pngDir}/${name}.png`, encodePng(ck, r.image));
      }
      if (!update) expect(hash, `pixels changed for "${name}" — inspect with GOLDEN_PNG_DIR, then UPDATE_GOLDENS=1 if intended`).toBe(goldens[name]);
    });
  }

  it("same pixels on a second render in the same process (warm caches)", async () => {
    const renderer = new Renderer(ck, fx.store);
    const a = await renderer.render(fx.preset, cases().shrinks);
    const b = await renderer.render(fx.preset, cases().shrinks);
    expect(sha256(b.image.pixels)).toBe(sha256(a.image.pixels));
  });

  // The 5 demo input sets from public/demo/demo.csv, on the real demo preset and assets.
  const demo = loadDemo();
  const parsed = fromCsv(demo.csv, demo.preset, demo.files);
  if (!parsed.ok) throw new Error(parsed.error);
  for (const row of parsed.rows) {
    it(`demo: ${row.set.name}`, async () => {
      const r = await new Renderer(ck, demo.store).render(demo.preset, row.set);
      expect(r.issues.filter((i) => i.severity === "error")).toEqual([]);
      expect(canShip(r)).toBe(true);
      const hash = sha256(r.image.pixels);
      actual[`demo_${row.set.name}`] = hash;
      if (pngDir) {
        mkdirSync(pngDir, { recursive: true });
        writeFileSync(`${pngDir}/demo_${row.set.name}.png`, encodePng(ck, r.image));
      }
      if (!update) expect(hash, `demo "${row.set.name}" pixels changed`).toBe(goldens[`demo_${row.set.name}`]);
    });
  }

  it.runIf(update)("writes hashes.json", () => {
    writeFileSync(HASHES, JSON.stringify(actual, null, 2) + "\n");
  });
});
