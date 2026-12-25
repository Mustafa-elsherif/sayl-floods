import type { Ground } from "./flood.ts";

export interface Facts {
  rows: number;
  cols: number;
  dx: number;
  /** Left, bottom, right and top of the satellite picture, in metres. */
  box: [number, number, number, number];
  /** The outer corner of the first cell, in metres. */
  corner: [number, number];
  mouth: [number, number];
  km2: number;
  longest_km: number;
  shares: Record<string, number[]>;
  rain: { years: [number, number][]; once_in: number[]; mm: number[]; low: number[]; high: number[] };
}

/** Heights as they are packed by sayl/atlas.py: centimetres above ten metres below the sea. */
export function unpack(bytes: ArrayBufferLike, { rows, cols, dx }: Pick<Facts, "rows" | "cols" | "dx">): Ground {
  const seen = new DataView(bytes as ArrayBuffer);
  const z = Float64Array.from({ length: rows * cols }, (_, i) => seen.getUint16(i * 2, true) / 100 - 10);
  return { rows, cols, dx, z, sea: Uint8Array.from(z, (v) => (v <= 0.3 ? 1 : 0)) };
}
