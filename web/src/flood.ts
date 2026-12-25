/** Water over land: the same solver as sayl/hydraulics.py, in the visitor's own browser.
 *
 * The local inertial form of the shallow water equations on a square grid. Only the rows and columns that have
 * water are visited, so a flood that covers two square kilometres costs what two square kilometres cost. */

const G = 9.81;
const DRY = 1e-4;
/** How many times faster than a wave of its own depth water may run. See the note in hydraulics.py. */
const FASTEST = 3;
export const WET = 0.05;

export interface Ground {
  rows: number;
  cols: number;
  /** Metres between one cell and the next. */
  dx: number;
  z: Float64Array;
  sea: Uint8Array;
}

export interface Choices {
  manning: number;
  /** What the ground drinks, in metres per second. */
  soak: number;
  /** The share of the longest stable step that is taken. */
  slow: number;
}

export const GRAVEL: Choices = { manning: 0.035, soak: 15 / 3.6e6, slow: 0.4 };

export class Flood {
  readonly h: Float64Array;
  readonly deepest: Float64Array;
  /** Seconds until five centimetres of water, or NaN. */
  readonly arrived: Float64Array;
  t = 0;
  came = 0;
  toSea = 0;
  soaked = 0;
  readonly #qx: Float64Array;
  readonly #qy: Float64Array;
  readonly #gate: Float64Array;
  /** The first and the last wet column of each row, one wider on each side. */
  readonly #from: Int32Array;
  readonly #to: Int32Array;

  readonly ground: Ground;
  readonly inlet: readonly number[];
  readonly choices: Choices;

  constructor(ground: Ground, inlet: readonly number[], choices: Choices = GRAVEL) {
    this.ground = ground;
    this.inlet = inlet;
    this.choices = choices;
    const { rows, cols } = ground;
    this.h = new Float64Array(rows * cols);
    this.deepest = new Float64Array(rows * cols);
    this.arrived = new Float64Array(rows * cols).fill(Number.NaN);
    this.#qx = new Float64Array(rows * (cols + 1));
    this.#qy = new Float64Array((rows + 1) * cols);
    this.#gate = new Float64Array(rows * cols).fill(1);
    this.#from = new Int32Array(rows).fill(cols);
    this.#to = new Int32Array(rows).fill(-1);
    for (const i of inlet) this.#touch(Math.floor(i / cols), i % cols);
  }

  #touch(r: number, c: number): void {
    if (c < this.#from[r]) this.#from[r] = c;
    if (c > this.#to[r]) this.#to[r] = c;
  }

  /** Go on until `until`, with a river of `flow(t)` cubic metres per second. */
  run(until: number, flow: (t: number) => number): void {
    const { ground, h, inlet, choices } = this;
    const { rows, cols, dx, sea } = ground;
    const [from, to] = [this.#from, this.#to];
    const cell = dx * dx;
    while (this.t < until - 1e-9) {
      let top = 0;
      for (let r = 0; r < rows; r++)
        for (let i = r * cols + from[r], e = r * cols + to[r]; i <= e; i++) if (h[i] > top) top = h[i];
      const dt = Math.min(5, (choices.slow * dx) / Math.sqrt(G * Math.max(top, 0.05)), until - this.t);
      this.#move(dt);
      const q = flow(this.t + dt / 2);
      this.came += q * dt;
      for (const i of inlet) h[i] += (q * dt) / inlet.length / cell;
      this.t += dt;
      const drink = choices.soak * dt;
      for (let r = 0; r < rows; r++) {
        for (let i = r * cols + from[r], e = r * cols + to[r]; i <= e; i++) {
          let deep = h[i];
          if (deep <= 0) continue;
          if (sea[i]) {
            this.toSea += deep * cell;
            h[i] = 0;
            continue;
          }
          const drunk = Math.min(deep, drink);
          this.soaked += drunk * cell;
          deep -= drunk;
          h[i] = deep;
          if (deep > this.deepest[i]) this.deepest[i] = deep;
          if (deep > WET && Number.isNaN(this.arrived[i])) this.arrived[i] = this.t;
        }
      }
    }
  }

  #move(dt: number): void {
    const { h, ground } = this;
    const { rows, cols, dx, z } = ground;
    const [qx, qy, gate, from, to] = [this.#qx, this.#qy, this.#gate, this.#from, this.#to];
    const n2 = this.choices.manning ** 2;
    const through = (a: number, b: number, q: number): number => {
      const [ha, hb] = [h[a], h[b]];
      if (ha <= DRY && hb <= DRY) return 0;
      const [ea, eb] = [z[a] + ha, z[b] + hb];
      const deep = Math.max(ea, eb) - Math.max(z[a], z[b]);
      if (deep <= DRY) return 0;
      const drag = (G * dt * n2 * Math.abs(q)) / (deep * deep * Math.cbrt(deep));
      const most = FASTEST * deep * Math.sqrt(G * deep);
      return Math.min(Math.max((q - (G * deep * dt * (eb - ea)) / dx) / (1 + drag), -most), most);
    };
    // Faces between the columns of a row, and between a row and the one above it.
    for (let r = 0; r < rows; r++) {
      for (let c = Math.max(1, from[r]), e = Math.min(cols - 1, to[r] + 1); c <= e; c++) {
        const [i, k] = [r * cols + c, r * (cols + 1) + c];
        qx[k] = through(i - 1, i, qx[k]);
      }
      if (r === 0) continue;
      for (let c = Math.min(from[r], from[r - 1]), e = Math.max(to[r], to[r - 1]); c <= e; c++) {
        const i = r * cols + c;
        qy[i] = through(i - cols, i, qy[i]);
      }
    }
    // No cell gives more water than it holds.
    for (let r = 0; r < rows; r++) {
      for (let c = from[r]; c <= to[r]; c++) {
        const [i, k] = [r * cols + c, r * (cols + 1) + c];
        const out = Math.max(qx[k + 1], 0) + Math.max(-qx[k], 0) + Math.max(qy[i + cols], 0) + Math.max(-qy[i], 0);
        gate[i] = out > 0 ? Math.min(1, (h[i] * dx) / (out * dt)) : 1;
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = Math.max(1, from[r]), e = Math.min(cols - 1, to[r] + 1); c <= e; c++) {
        const [i, k] = [r * cols + c, r * (cols + 1) + c];
        const q = qx[k];
        if (q === 0) continue;
        const moved = (q * (q > 0 ? gate[i - 1] : gate[i]) * dt) / dx;
        qx[k] = (moved * dx) / dt;
        h[i - 1] -= moved;
        h[i] += moved;
      }
    }
    for (let r = 1; r < rows; r++) {
      for (let c = Math.min(from[r], from[r - 1]), e = Math.max(to[r], to[r - 1]); c <= e; c++) {
        const i = r * cols + c;
        const q = qy[i];
        if (q === 0) continue;
        const moved = (q * (q > 0 ? gate[i - cols] : gate[i]) * dt) / dx;
        qy[i] = (moved * dx) / dt;
        h[i - cols] -= moved;
        h[i] += moved;
      }
    }
    this.#spread();
  }

  /** Widen each row to the water that has just reached it. Water moves by one cell in a step at most. */
  #spread(): void {
    const { h, ground } = this;
    const { rows, cols } = ground;
    const [from, to] = [this.#from, this.#to];
    const [was, had] = [from.slice(), to.slice()];
    for (let r = 0; r < rows; r++) {
      const low = Math.min(was[r], was[r - 1] ?? cols, was[r + 1] ?? cols);
      const high = Math.max(had[r], had[r - 1] ?? -1, had[r + 1] ?? -1);
      if (high < 0) continue;
      const row = r * cols;
      for (let c = Math.max(0, low - 1); c < from[r] && c <= high + 1; c++) if (h[row + c] > 0) from[r] = c;
      for (let c = Math.min(cols - 1, high + 1); c > to[r] && c >= low - 1; c--) if (h[row + c] > 0) to[r] = c;
    }
  }
}
