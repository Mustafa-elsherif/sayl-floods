import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { Flood, type Ground, WET } from "../src/flood.ts";
import { unpack } from "../src/ground.ts";

const data = (name: string) => readFileSync(new URL(`../public/data/${name}`, import.meta.url));
const facts = JSON.parse(data("facts.json").toString());

function valley(rows = 9, cols = 120): Ground {
  const z = new Float64Array(rows * cols);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) z[r * cols + c] = (cols - c) * 0.3 + Math.abs(r - 4) * 0.8;
  const sea = new Uint8Array(rows * cols);
  for (let r = 0; r < rows; r++) sea[r * cols + cols - 1] = 1;
  return { rows, cols, dx: 30, z, sea };
}

test("no water is made or lost", () => {
  const f = new Flood(valley(), [4 * 120 + 1]);
  f.run(3 * 3600, (t) => (t < 3600 ? 60 : 0));
  const left = f.h.reduce((a, b) => a + b, 0) * 900;
  expect(f.came).toBeGreaterThan(200_000);
  expect(Math.abs(f.came - f.toSea - f.soaked - left) / f.came).toBeLessThan(1e-9);
  expect(f.toSea).toBeGreaterThan(0);
});

test("a steady river has the depth that Manning gives", () => {
  const [rows, cols] = [3, 160];
  const z = Float64Array.from({ length: rows * cols }, (_, i) => (cols - (i % cols)) * 20 * 0.02);
  const sea = Uint8Array.from({ length: rows * cols }, (_, i) => (i % cols === cols - 1 ? 1 : 0));
  const f = new Flood({ rows, cols, dx: 20, z, sea }, [0, cols, 2 * cols], { manning: 0.035, soak: 0, slow: 0.4 });
  f.run(2 * 3600, () => 1.5 * rows * 20);
  expect(f.h[cols + 80]).toBeCloseTo(((1.5 * 0.035) / Math.sqrt(0.02)) ** 0.6, 2);
});

test("the page and the paper agree: the same flood as in Python, on the real fan", () => {
  const want = JSON.parse(data("reference.json").toString());
  const ground = unpack(new Uint8Array(data("ground.bin")).buffer, facts);
  const [r, c] = facts.mouth;
  const f = new Flood(
    ground,
    [-1, 0, 1].map((k) => (r + k) * facts.cols + c),
  );
  const [up, down, peak] = [2 * 3600, 9 * 3600, (2 * want.volume) / (9 * 3600)];
  f.run(want.until, (t) => (t < up ? (peak * t) / up : Math.max(0, (peak * (down - t)) / (down - up))));
  const wet = f.deepest.reduce((n, d) => n + (d > WET ? 1 : 0), 0) * 9e-4;
  expect(wet / want.wet_km2).toBeCloseTo(1, 1);
  expect(f.toSea / want.to_sea).toBeCloseTo(1, 2);
  const off = want.cells
    .map((i: number, k: number) => Math.abs(f.deepest[i] - want.deepest[k]))
    .toSorted((a: number, b: number) => a - b);
  // Heights were rounded to the centimetre for the page, so depths differ by about that much.
  expect(off[Math.floor(off.length / 2)]).toBeLessThan(0.01);
  expect(off[Math.floor(off.length * 0.95)]).toBeLessThan(0.05);
}, 60_000);
