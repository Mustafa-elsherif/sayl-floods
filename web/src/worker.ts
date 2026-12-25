import { Flood, GRAVEL, type Ground } from "./flood.ts";
import { at } from "./river.ts";

export interface Order {
  n: number;
  ground: Ground;
  inlet: number[];
  flows: number[];
  /** Seconds since the rain began, and how many between two frames. */
  from: number;
  until: number;
  every: number;
}
export interface Frame {
  n: number;
  t: number;
  /** Depth of each cell in steps of two centimetres. */
  depth: Uint8Array<ArrayBuffer>;
  done: boolean;
  toSea: number;
  soaked: number;
  arrived?: Float32Array<ArrayBuffer>;
  deepest?: Float32Array<ArrayBuffer>;
}

let now = 0;
self.addEventListener("message", ({ data }: MessageEvent<Order>) => {
  now = data.n;
  const flood = new Flood(data.ground, data.inlet, { ...GRAVEL, slow: 0.6 });
  flood.t = data.from;
  const send = (frame: Frame) =>
    self.postMessage(frame, {
      transfer: [frame.depth.buffer, ...[frame.arrived, frame.deepest].flatMap((a) => (a ? [a.buffer] : []))],
    });
  const go = () => {
    // A newer order has come in while this one was being worked on.
    if (now !== data.n) return;
    flood.run(Math.min(flood.t + data.every, data.until), (t) => at(data.flows, t));
    const done = flood.t >= data.until - 1;
    const depth = Uint8Array.from(flood.h, (h) => Math.min(255, Math.round(h * 50)));
    const last = done
      ? { arrived: Float32Array.from(flood.arrived), deepest: Float32Array.from(flood.deepest) }
      : {};
    send({ n: data.n, t: flood.t, depth, done, toSea: flood.toSea, soaked: flood.soaked, ...last });
    if (!done) setTimeout(go);
  };
  go();
});
