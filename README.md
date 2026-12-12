# Onto Composer

Input nodes → Composer (a saved layout preset) → one PNG, for one product or a CSV of many. The same inputs give the same pixels.

**Live:** https://onto-composer.vercel.app (no login) · **Video:** _TODO_ · ![CI](https://github.com/Amankumar321/onto-composer/actions/workflows/ci.yml/badge.svg)

Try it: edit the Title node, click **Edit ↗** to open the layout editor, then go back to the canvas and use **Run batch… → Use the demo CSV → Verify**.

## 1. Three choices, and what I rejected
1. **One render engine everywhere: Skia** (CanvasKit WASM, pinned to 0.42.0, on the CPU, in a Web Worker). The same code draws the preview, the export, the batch and the Node tests. Export encodes the exact pixels already on screen and never renders again. *Rejected:* Canvas 2D (pixels differ per browser, no text wrapping), and screenshots of the DOM or SVG.
2. **A preset is data, kept apart from the input values.** It declares named `inputs`. Each layer reads an input or holds a fixed value. A CSV row, or the wires into a Composer, is just an `InputSet`. Files are referenced by sha256. Every edit is a named pure action, and files are versioned with migrations.
   ```ts
   Preset   { schemaVersion, id, name, artboard, fonts[], inputs[{key,type,name,required,placeholder?}], layers[] /* back→front */ }
   Layer    { id, type, name, box{x,y,width,height}, opacity, blendMode, visible, content?: {type:"input",key}|{type:"fixed",value}, style }
   InputSet { id, name, values: { [key]: string | { asset: "sha256:…" } } }
   ```
   Layer types and input types are registries. I tested this on a branch: a new `rect` layer was one folder plus 6 registry lines ([try/rect-layer](https://github.com/Amankumar321/onto-composer/compare/main...try/rect-layer)). *Rejected:* binding layers straight to graph nodes, and boxes in 0–1 units.
3. **Content fits a fixed box, and problems are data.** Text shrinks 1px at a time down to its minimum size; below that it is a `text_overflow` error. A word is never split. Images use contain or cover plus a 3×3 position, so a tall image in a wide box is letterboxed or cropped where the user chose. Problems come back as issues on their layer, and **an output with an error can't be exported**. *Rejected:* "…" truncation, boxes that grow on their own, and throwing errors.

## 2. Limits
- Title and tagline shrink separately: a long title doesn't push the tagline down.
- In the overflow error state, text is shown at the minimum size and clipped at the box: you see what doesn't fit, but it can't be exported.
- Only the bundled fonts. One format per preset (no 1:1 → 9:16). Cut for time: undo/redo, snapping, trim, rotation, column mapping for CSVs.
- An imported preset needs its image files in that browser. Desktop only.
- Determinism can break with another Skia or renderer version (stamped in `report.json`), on browsers or CPUs I didn't test, or on huge artboards. The Fit zoom is the browser scaling the exact buffer: display only.

## 3. Verification
- **Golden pixel tests:** sha256 of the RGBA pixels for edge cases and the 5 demo rows, in CI on Linux and on macOS. 73 tests in total.
- **Verify in the app:** it re-renders every row and compares the hashes with the first run and with the CI goldens. Chrome and Safari on macOS: 5/5 demo rows identical on re-render and equal to the goldens made by Node on Linux.
- **Export:** I decoded the exported PNGs and the zip, and their hashes equal the hashes on screen and the goldens. I also clicked through every feature in headless Chrome with a script.
- **Not verified:** Firefox, Windows and Linux browsers, mobile, batches over ~20 rows, colour profiles inside images.

## 4. An agent's wrong work
_TODO: confirm._ The agent built Export PNG, and typecheck and tests passed. I had it download and decode the file in a real browser: the export **never finished**. It had spread the whole render result into the worker message, so the old render's `id` replaced the job's `id`, the reply matched no job, and the queue stalled. We fixed it by sending only `width`, `height` and `pixels`. Since then every feature ends with a browser check, not just green tests.

## 5. Next primitive
**Stack**, an auto-layout group: children flow top to bottom with a gap, so a 3-line title pushes the tagline down instead of both shrinking. One layout then survives long copy across 100 products. It is just another layer type.

## 6. Hours
_TODO_, planning included.

<sub>Vite · React 19 · TypeScript · canvaskit-wasm · zod · zustand + immer · React Flow · react-moveable · shadcn/ui. Run: `pnpm i && pnpm dev`, `pnpm test`. Agent guide: [CLAUDE.md](CLAUDE.md).</sub>
