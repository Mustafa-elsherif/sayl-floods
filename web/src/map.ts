import type { Facts } from "./ground.ts";

export interface View {
  /** Metres of ground for each pixel of the screen. */
  metres: number;
  /** What is in the middle, in cells. */
  r: number;
  c: number;
}
const CELL = 30;

/** The satellite picture, the water on it, and what the visitor has drawn. */
export class FanMap {
  readonly canvas: HTMLCanvasElement;
  readonly #pen: CanvasRenderingContext2D;
  readonly #water: HTMLCanvasElement;
  readonly #ink: CanvasRenderingContext2D;
  readonly #paint: ImageData;
  readonly #facts: Facts;
  #picture: HTMLImageElement | null = null;
  view: View;
  pin: { r: number; c: number } | null = null;
  drawn: { kind: "wall" | "ditch"; path: { r: number; c: number }[] }[] = [];
  /** Where the sea of the page may cover the map, in pixels on each side. */
  inset = { left: 0, right: 0, top: 0, bottom: 0 };

  constructor(canvas: HTMLCanvasElement, facts: Facts) {
    this.canvas = canvas;
    this.#facts = facts;
    this.#pen = canvas.getContext("2d") as CanvasRenderingContext2D;
    this.#water = document.createElement("canvas");
    this.#water.width = facts.cols;
    this.#water.height = facts.rows;
    this.#ink = this.#water.getContext("2d") as CanvasRenderingContext2D;
    this.#paint = this.#ink.createImageData(facts.cols, facts.rows);
    this.view = { metres: 12, r: facts.rows / 2, c: facts.cols / 2 };
  }

  async load(url: string): Promise<void> {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    this.#picture = picture;
  }

  /** Show the whole fan, from the mouth to the shore, in the part of the screen that nothing covers. */
  fit(): void {
    const { width, height } = this.canvas.getBoundingClientRect();
    const [wide, high] = [width - this.inset.left - this.inset.right, height - this.inset.top - this.inset.bottom];
    const box = { top: 86, bottom: 292, left: 148, right: 296 };
    const metres = Math.max(((box.right - box.left) * CELL) / wide, ((box.bottom - box.top) * CELL) / high);
    const [r, c] = [(box.top + box.bottom) / 2, (box.left + box.right) / 2];
    this.view = {
      metres,
      r: r - (((this.inset.top - this.inset.bottom) / 2) * metres) / CELL,
      c: c - (((this.inset.left - this.inset.right) / 2) * metres) / CELL,
    };
  }

  /** The cell under a point of the page. */
  cell(x: number, y: number): { r: number; c: number } {
    const box = this.canvas.getBoundingClientRect();
    const k = this.view.metres / CELL;
    return {
      r: this.view.r + (y - box.top - box.height / 2) * k,
      c: this.view.c + (x - box.left - box.width / 2) * k,
    };
  }

  zoom(by: number, x?: number, y?: number): void {
    const box = this.canvas.getBoundingClientRect();
    const [px, py] = [x ?? box.left + box.width / 2, y ?? box.top + box.height / 2];
    const before = this.cell(px, py);
    this.view.metres = Math.min(40, Math.max(2, this.view.metres / by));
    const after = this.cell(px, py);
    this.view.r += before.r - after.r;
    this.view.c += before.c - after.c;
    this.#hold();
  }

  move(dx: number, dy: number): void {
    const k = this.view.metres / CELL;
    this.view.r -= dy * k;
    this.view.c -= dx * k;
    this.#hold();
  }

  #hold(): void {
    this.view.r = Math.min(this.#facts.rows, Math.max(0, this.view.r));
    this.view.c = Math.min(this.#facts.cols, Math.max(0, this.view.c));
  }

  /** Lay the water between two frames on its own small canvas. Flood water here is brown: it carries the wadi. */
  water(a: Uint8Array | null, b: Uint8Array | null, mix: number): void {
    const { data } = this.#paint;
    for (let i = 0, k = 0; k < data.length; i++, k += 4) {
      const [was, will] = [a?.[i] ?? 0, b?.[i] ?? 0];
      const deep = (was + (will - was) * mix) / 50;
      if (deep < 0.02) {
        data[k + 3] = 0;
        continue;
      }
      const s = Math.min(1, Math.sqrt(deep / 1.6));
      // The head of the flood is a line of foam.
      const foam = was < 2 && will > 3 ? 0.75 : 0;
      data[k] = 176 - 92 * s + foam * (246 - 176 + 92 * s);
      data[k + 1] = 126 - 78 * s + foam * (226 - 126 + 78 * s);
      data[k + 2] = 72 - 48 * s + foam * (190 - 72 + 48 * s);
      data[k + 3] = 130 + 115 * s;
    }
    this.#ink.putImageData(this.#paint, 0, 0);
  }

  draw(): void {
    const { canvas, view } = this;
    const pen = this.#pen;
    const box = canvas.getBoundingClientRect();
    const dense = Math.min(devicePixelRatio || 1, 2);
    const [w, h] = [Math.round(box.width * dense), Math.round(box.height * dense)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    const k = (CELL / view.metres) * dense;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = "#050b13";
    pen.fillRect(0, 0, w, h);
    pen.setTransform(k, 0, 0, k, w / 2 - view.c * k, h / 2 - view.r * k);
    pen.imageSmoothingEnabled = true;
    pen.imageSmoothingQuality = "high";
    const { box: seen, corner } = this.#facts;
    if (this.#picture) {
      const [x, y] = [(seen[0] - corner[0]) / CELL, (corner[1] - seen[3]) / CELL];
      pen.drawImage(this.#picture, x, y, (seen[2] - seen[0]) / CELL, (seen[3] - seen[1]) / CELL);
    }
    pen.drawImage(this.#water, 0, 0);
    pen.lineCap = pen.lineJoin = "round";
    for (const { kind, path } of this.drawn) {
      for (const [wide, colour] of kind === "wall"
        ? [
            [2.6, "#fff"],
            [1.6, "#b3261e"],
          ]
        : [
            [2.6, "#fff"],
            [1.6, "#0f6b70"],
          ]) {
        pen.lineWidth = wide as number;
        pen.strokeStyle = colour as string;
        if (kind === "ditch") pen.setLineDash([3, 2.4]);
        pen.beginPath();
        path.forEach((p, i) => (i ? pen.lineTo(p.c, p.r) : pen.moveTo(p.c, p.r)));
        pen.stroke();
        pen.setLineDash([]);
      }
    }
    if (this.pin) {
      const size = (18 * dense) / k;
      const [x, y] = [this.pin.c + 0.5, this.pin.r + 0.5];
      pen.beginPath();
      pen.moveTo(x, y);
      pen.bezierCurveTo(
        x - size * 0.2,
        y - size * 0.7,
        x - size * 0.72,
        y - size * 0.9,
        x - size * 0.72,
        y - size * 1.5,
      );
      pen.arc(x, y - size * 1.5, size * 0.72, Math.PI, 0);
      pen.bezierCurveTo(x + size * 0.72, y - size * 0.9, x + size * 0.2, y - size * 0.7, x, y);
      pen.fillStyle = "#ffd23f";
      pen.strokeStyle = "#1b120b";
      pen.lineWidth = (2 * dense) / k;
      pen.fill();
      pen.stroke();
      pen.beginPath();
      pen.arc(x, y - size * 1.5, size * 0.27, 0, 7);
      pen.fillStyle = "#1b120b";
      pen.fill();
    }
  }
}
