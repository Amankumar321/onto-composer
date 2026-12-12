# CLAUDE.md: working on Onto Composer

## Commands
- `pnpm dev`: app at localhost:5173. `pnpm build`: typecheck + production build.
- `pnpm test`: vitest (unit + golden pixel tests, real CanvasKit in Node). `pnpm typecheck`.
- `UPDATE_GOLDENS=1 pnpm test`: rewrite `tests/golden/hashes.json`. Only do this when a pixel change is **intended**, and say so in the commit. `GOLDEN_PNG_DIR=/some/dir` also writes the PNGs so you can look at them.

## Map
- `src/core/`: pure TypeScript. No React, no DOM. It runs in the worker and in Node tests.
  - `schema/`: zod schemas (Preset, InputSet, Workflow) + `load.ts` (parse → migrate → validate; files newer than the app are refused).
  - `render/render.ts`: `Renderer.render(preset, inputSet)`: check → load (the only IO) → layout (a pure plan) → paint. Problems are returned as `issues`, never thrown. `canShip()` gates export and batch.
  - `registry/`: layer types and input types. `actions/presetActions.ts` and `workflow/actions.ts` are the only way to change documents.
  - `csv/`, `batch/` (report, verify), `library.ts`, `workflow/evaluate.ts` (wires → InputSet; dead wires).
- `src/layers/<type>/`: one folder per layer type: `schema.ts`, `core.ts` (layout + paint), `ui.tsx` (inspector).
- `src/worker/`: one render worker, typed postMessage; `client.ts` (latest preview wins, batch jobs queue in order).
- `src/state/`: `app.ts` (saved documents; `apply(presetId, action)`), `session.ts` (selection, zoom, draft; never saved).
- `src/ui/`: `editor/`, `workflow/` (React Flow adapter + nodes), `batch/`, `layerUi.tsx` and `inputTypeUi.tsx` (UI registries).
- `public/demo/`: demo files. `manifest.json` maps each path to its sha256; the app checks them on load.

## Rules
- **Determinism.** Every pixel comes from `Renderer` (Skia CPU). Never draw output with Canvas 2D or the DOM. `canvaskit-wasm` stays pinned to an exact version. Set sampling explicitly. Read pixels as unpremultiplied RGBA8888 sRGB. No `Date`, `Math.random` or locale-dependent formatting in core.
- **Preview = export.** Export encodes the buffer already rendered for the screen (`encodePng(rendered)`), and only when it is fresh, there is no draft and `canShip` is true.
- **Edits go through named pure actions** (immer). A rule violation throws `ActionError(message)`, and the store shows it as a toast. The UI never mutates a preset.
- Saved shapes change only with a `schemaVersion` bump and a migration in `load.ts` that keeps the old look.
- After a change: `pnpm typecheck && pnpm test`, then check it in a real browser (`pnpm build && pnpm preview`). Green tests alone have missed real bugs here.
- Commits are small, with conventional messages. Dependency changes go in the same commit as the code that needs them.

## Adding a layer type (for example `rect`)
1. `src/layers/rect/schema.ts`: extend `layerBaseShape` with `type: z.literal("rect")`, its `style`, and `content` (or none).
2. `src/layers/rect/core.ts`: a `LayerTypeDef` (`accepts` = the input type or `null`, `assets`, `layout` → plan + issues, `paint`).
3. Register it: one line in `core/schema/preset.ts` (the `Layer` union), one in `core/registry/layerTypes.ts`, one in `ui/layerUi.tsx`.
4. Add a golden fixture in `tests/golden/`.

Adding an input type works the same way: `core/registry/inputTypes.ts` + `ui/inputTypeUi.tsx` + `InputType` in `schema/common.ts`.
