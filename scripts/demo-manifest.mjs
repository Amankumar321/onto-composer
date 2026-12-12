// Writes public/demo/manifest.json: every demo file → "sha256:<hex>". Tests check it matches the files.
// Run after changing any demo asset: node scripts/demo-manifest.mjs
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
const root = "public/demo";
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(`${d}/${f}`).isDirectory() ? walk(`${d}/${f}`) : [`${d}/${f}`]));
const files = walk(root).filter((f) => /\.(png|jpe?g|webp|ttf|otf)$/i.test(f)).sort();
const manifest = Object.fromEntries(files.map((f) => [f.slice(root.length + 1), `sha256:${createHash("sha256").update(readFileSync(f)).digest("hex")}`]));
writeFileSync(`${root}/manifest.json`, JSON.stringify(manifest, null, 2) + "\n");
console.log(`${files.length} files`);
