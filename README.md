# Onto Composer

A node-based image composer. Wire text and image inputs into a **Composer** node that holds a layout preset, and get a PNG out. Run it once, or over every row of a CSV. **The same inputs always give the same pixels**, in any browser and in the tests.

**Live demo:** https://onto-composer.vercel.app (no login) · ![CI](https://github.com/Amankumar321/onto-composer/actions/workflows/ci.yml/badge.svg)

Try it: edit the Title node on the canvas, click **Edit ↗** to open the layout editor, then go back and use **Run batch… → Use the demo CSV → Verify**.

## Features
- **Workflow canvas:** input nodes → Composer → Output, with a live preview. Wires that no longer match the preset stay visible in red instead of disappearing.
- **Layout editor:** text and image layers with drag/resize, fit rules, fonts, colour, opacity and blend modes. Inputs can be renamed and marked required or optional.
- **Inputs that don't fit:** text shrinks to fit its box down to a minimum size, then becomes an error. Images are contained or cropped at a chosen position. Missing or broken inputs are reported on their layer.
- **Export and batch:** PNG export of exactly what is on screen. A batch takes a CSV plus its images and gives a zip with one PNG per good row and a `report.json`. Rows with errors are reported, never exported.
- **Verify:** re-renders every row and checks that the pixels are identical. For the demo it also compares against the reference hashes from CI.
- **Presets as files:** save as copy, download and import JSON. Everything is saved in the browser.

## How it works
- **One renderer.** All pixels come from Skia ([CanvasKit](https://skia.org/docs/user/modules/canvaskit/), pinned, CPU) in a Web Worker. The preview, the export, the batch and the Node tests run the same code. Export encodes the buffer already shown on screen; it never renders a second time.
- **Render pipeline:** `check → load → layout → paint`. Layout is a pure plan. Problems come back as `issues`, never as thrown errors, and `canShip()` decides whether a result can be exported.
- **A preset is data**, kept apart from the values that fill it:
  ```ts
  Preset   { schemaVersion, id, name, artboard, fonts[], inputs[{ key, type, name, required, placeholder? }], layers[] /* back → front */ }
  Layer    { id, type, name, box{ x, y, width, height }, opacity, blendMode, visible, content?: { type: "input", key } | { type: "fixed", value }, style }
  InputSet { id, name, values: { [key]: string | { asset: "sha256:…" } } }
  ```
  The wires into a Composer and a CSV row both become an `InputSet`. Files are referenced by their sha256. Edits are named pure actions, and saved files are validated with zod and migrated by `schemaVersion`.
- **Extensible.** Layer types and input types are registries. A new layer type is one folder (`schema.ts`, `core.ts`, `ui.tsx`) plus a line in each registry. The [try/rect-layer](https://github.com/Amankumar321/onto-composer/compare/main...try/rect-layer) branch adds a rectangle layer this way.

## Develop
```sh
pnpm i
pnpm dev          # http://localhost:5173
pnpm test         # unit + golden pixel tests (real CanvasKit in Node)
pnpm typecheck
pnpm build && pnpm preview
```
Golden tests hash the RGBA pixels of edge cases and the demo rows; CI runs them on Linux; they also pass on macOS. After an intended pixel change, run `UPDATE_GOLDENS=1 pnpm test` (add `GOLDEN_PNG_DIR=/some/dir` to look at the images first).

```
src/core/      pure TypeScript: schemas, render pipeline, registries, actions, CSV, batch
src/layers/    one folder per layer type (schema, layout + paint, inspector UI)
src/worker/    the render worker and its client
src/ui/        canvas (React Flow), layout editor, batch dialog
tests/         unit and golden tests
```
[CLAUDE.md](CLAUDE.md) has the project rules and how to add a layer type.

## Limits
- Desktop only. Bundled fonts only. One artboard size per preset.
- Not yet: undo/redo, snapping, rotation, CSV column mapping.
- A preset imported from JSON needs its image files in that browser.
- Tested on Chrome and Safari (macOS). Other browsers and OSes are not verified.

## Stack
Vite · React 19 · TypeScript · canvaskit-wasm · zod · zustand + immer · React Flow · react-moveable · shadcn/ui · Tailwind. Demo images and fonts: [public/demo/CREDITS.md](public/demo/CREDITS.md).
