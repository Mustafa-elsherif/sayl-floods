/** From rain on the mountains to the river at their foot: the same sums as sayl/runoff.py. */

/** The rain that runs off, in millimetres, by the curve number of the Soil Conservation Service. */
export function runoff(rain: number, curve: number): number {
  const holds = 25400 / curve - 254;
  const left = Math.max(rain - 0.2 * holds, 0);
  return left > 0 ? left ** 2 / (left + holds) : 0;
}

export const STEP = 1800;

/** Cubic metres per second in each half hour since the rain began, when it falls evenly for `hours`. */
export function river(
  rain: number,
  hours: number,
  curve: number,
  km2: number,
  shares: readonly number[],
): number[] {
  const steps = Math.max(1, Math.round(hours * 2));
  const out = Array.from({ length: steps + shares.length }, () => 0);
  let before = 0;
  for (let s = 0; s < steps; s++) {
    const now = runoff((rain * (s + 1)) / steps, curve);
    const cubic = ((now - before) * km2 * 1000) / STEP;
    before = now;
    for (let k = 0; k < shares.length; k++) out[s + k] += cubic * shares[k];
  }
  return out;
}

/** The river at any moment: each half hour's flow stands at its middle, with straight lines between. */
export function at(flows: readonly number[], t: number): number {
  const x = t / STEP - 0.5;
  const i = Math.floor(x);
  const [a, b] = [flows[i] ?? 0, flows[i + 1] ?? 0];
  return a + (b - a) * (x - i);
}
