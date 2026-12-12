import { describe, expect, it } from "vitest";
import { fromCsv, slugify } from "../../src/core/csv/fromCsv";
import { loadDemo } from "../demo";
import { refOf } from "../helpers";

const demo = loadDemo();

describe("csv → input sets", () => {
  it("parses the demo CSV into 5 sets with image cells matched to files", () => {
    const r = fromCsv(demo.csv, demo.preset, demo.files);
    if (!r.ok) throw new Error(r.error);
    expect(r.rows.map((x) => x.set.name)).toEqual(["teacup", "bottle", "canteen", "recorder", "computer"]);
    expect(r.rows.every((x) => x.issues.length === 0)).toBe(true);
    expect(r.rows[0]!.set.values.product).toEqual({ asset: demo.manifest["products/teacup.png"] });
    expect(r.rows[4]!.set.values.tagline).toBe("5 KB of memory, endless ideas.");
  });

  it("matches headers by key or by name, case-insensitively", () => {
    const csv = "Name,Product,TITLE\nx,teacup.png,Hello";
    const r = fromCsv(csv, demo.preset, demo.files);
    expect(r.ok && r.rows[0]!.set.values.title).toBe("Hello");
  });

  it("lists the expected columns when a required one is missing", () => {
    const r = fromCsv("name,title\na,Hi", demo.preset, demo.files);
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Missing column: product") });
  });

  it("matches image cells by basename, case-insensitively, and reports unknown / ambiguous files", () => {
    const other = { path: "other/teacup.png", ref: refOf(new Uint8Array([1, 2, 3])) };
    const csv = "product,title\nTEACUP.PNG,a\nmissing.png,b\nsome/dir/bottle.png,c";
    const plain = fromCsv(csv, demo.preset, demo.files);
    if (!plain.ok) throw new Error(plain.error);
    expect(plain.rows[0]!.set.values.product).toBeDefined();
    expect(plain.rows[1]!.issues).toMatchObject([{ code: "file_not_found", inputKey: "product" }]);
    expect(plain.rows[2]!.set.values.product).toEqual({ asset: demo.manifest["products/bottle.png"] });
    const amb = fromCsv(csv, demo.preset, [...demo.files, other]);
    expect(amb.ok && amb.rows[0]!.issues[0]!.code).toBe("file_ambiguous");
  });

  it("gives every row a unique, stable name", () => {
    const r = fromCsv("name,product,title\nA,teacup.png,x\nA,teacup.png,y\n,teacup.png,z", demo.preset, demo.files);
    expect(r.ok && r.rows.map((x) => x.set.name)).toEqual(["a", "a-2", "row-3"]);
  });

  it("slugifies like input keys", () => {
    expect(slugify("Product Image")).toBe("product_image");
    expect(slugify("  Café — Title ")).toBe("cafe_title");
  });
});
