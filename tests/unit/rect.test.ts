import { describe, expect, it } from "vitest";
import * as A from "../../src/core/actions/presetActions";
import { Renderer } from "../../src/core/render/render";
import { loadDemo } from "../demo";
import { loadCk } from "../helpers";

describe("rect layer renders", () => {
  it("draws its fill with no issues", async () => {
    const { preset, store } = loadDemo();
    const { preset: p, layerId } = A.addLayer(preset, "rect", { id: "layer_rect" });
    const p2 = A.setLayerBox(A.setLayerStyle(p, layerId, { fill: "#FF0000" }), layerId, { x: 0, y: 0, width: 10, height: 10 });
    const r = await new Renderer(await loadCk(), store).render(p2, { id: "s", name: "s", values: {} });
    expect(r.issues.filter((i) => i.layerId === layerId)).toEqual([]);
    expect([...r.image.pixels.slice(4 * (5 * r.image.width + 5), 4 * (5 * r.image.width + 5) + 4)]).toEqual([255, 0, 0, 255]);
  });
});
