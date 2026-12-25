import { expect, test } from "vitest";
import { at, river, runoff, STEP } from "../src/river.ts";

test("the curve number as the handbook has it", () => {
  expect(runoff(4 * 25.4, 80) / 25.4).toBeCloseTo(2.04, 2);
  expect(runoff(5, 80)).toBe(0);
});

test("what comes down is what ran off", () => {
  const shares = [0.1, 0.5, 0.3, 0.1];
  const flows = river(30, 3, 85, 3500, shares);
  const total = flows.reduce((a, b) => a + b, 0) * STEP;
  expect(total).toBeCloseTo(runoff(30, 85) * 3500 * 1000, 0);
  let sum = 0;
  for (let t = -STEP; t < (flows.length + 1) * STEP; t += 60) sum += at(flows, t + 30) * 60;
  expect(sum / total).toBeCloseTo(1, 3);
});
