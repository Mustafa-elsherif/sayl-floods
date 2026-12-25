import "@fontsource-variable/cairo";
import "./style.css";
import { gauge } from "./gauge.ts";
import type { Ground } from "./flood.ts";
import { type Facts, unpack } from "./ground.ts";
import { el, svg } from "./html.ts";
import { FanMap } from "./map.ts";
import { proof } from "./proof.ts";
import { river, runoff, STEP } from "./river.ts";
import { hours, language, number, say } from "./say.ts";
import type { Frame, Order } from "./worker.ts";

const EVERY = 600;
const base = import.meta.env.BASE_URL;
const page = document.querySelector("#page") as HTMLElement;
document.documentElement.lang = language;
document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
document.title = say(
  "سيل: من مطر الجبل إلى شوارع نويبع",
  "Sayl: from rain on the mountain to the streets of Nuweiba",
);

const get = async (file: string): Promise<Response> => {
  const reply = await fetch(`${base}data/${file}`);
  if (!reply.ok) throw new Error(`${file}: ${reply.status}`);
  return reply;
};
const [facts, packed] = await Promise.all([
  get("facts.json").then((r) => r.json() as Promise<Facts>),
  get("ground.bin").then((r) => r.arrayBuffer()),
]).catch((why: unknown) => {
  page.replaceChildren(
    el(
      "div",
      { class: "wait", role: "alert" },
      el("p", {}, say("لم تصل أرض نويبع. جرّب مرة أخرى.", "The ground of Nuweiba did not arrive.")),
      el("button", { type: "button", onclick: () => location.reload() }, say("أعد المحاولة", "Try again")),
    ),
  );
  throw why;
});
const ground = unpack(packed, facts);

const state = {
  rain: 30,
  rock: 85,
  speed: "2.0",
  tool: "pin" as "pin" | "wall" | "ditch",
  t: 0,
  playing: true,
};
let flows: number[] = [];
let [from, until] = [0, 0];
let frames: Frame[] = [];
let order = 0;
let before: number | null = null;
let worker: Worker | null = null;

const canvas = el("canvas", {
  tabindex: 0,
  role: "img",
  "aria-label": say("نويبع من الفضاء، والسيل يجري عليها", "Nuweiba from space, with the flood running over it"),
});
const map = new FanMap(canvas, facts);
map.pin = { r: 121, c: 238 };

const headline = el("h1", { "aria-live": "polite" });
const place = el("p", { class: "place" });
const total = el("p", { class: "total" });
const clock = el("output", { class: "clock" });

/* ---------------------------------------------------------------- the river, and time along it */
const [WIDE, HIGH] = [1000, 90];
const bed = svg("path", { class: "river" });
const ran = svg("path", { class: "river ran" });
const line = svg("line", { y1: 0, y2: HIGH, class: "now" });
const clip = svg("rect", { x: 0, y: 0, height: HIGH, width: 0 });
const strip = svg(
  "svg",
  { viewBox: `0 0 ${WIDE} ${HIGH}`, preserveAspectRatio: "none", "aria-hidden": "true" },
  svg("clipPath", { id: "ran" }, clip),
  bed,
  ran,
  line,
);
ran.setAttribute("clip-path", "url(#ran)");
const scrub = el("input", {
  type: "range",
  min: 0,
  max: 1000,
  value: 0,
  "aria-label": say("الوقت منذ بداية المطر", "Time since the rain began"),
  oninput: () => {
    state.playing = false;
    state.t = from + (Number(scrub.value) / 1000) * (until - from);
    told();
  },
});
const play = el("button", {
  type: "button",
  class: "play",
  onclick: () => {
    if (!state.playing && state.t >= until - EVERY) state.t = from;
    state.playing = !state.playing;
    told();
  },
});

/* ---------------------------------------------------------------- working it out */
function shaped(): Ground {
  if (map.drawn.length === 0) return ground;
  const z = ground.z.slice();
  for (const { kind, path } of map.drawn) {
    for (let i = 0; i < path.length; i++) {
      const [a, b] = [path[i], path[i + 1] ?? path[i]];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.r - a.r, b.c - a.c) * 2));
      for (let s = 0; s <= steps; s++) {
        const [r, c] = [Math.floor(a.r + ((b.r - a.r) * s) / steps), Math.floor(a.c + ((b.c - a.c) * s) / steps)];
        // A line one cell wide would leak at its corners.
        for (const [dr, dc] of [
          [0, 0],
          [0, 1],
        ]) {
          const k = (r + dr) * ground.cols + c + dc;
          if (ground.sea[k] || r < 0 || r >= ground.rows || c < 0 || c + dc >= ground.cols) continue;
          z[k] = kind === "wall" ? Math.max(z[k], ground.z[k] + 4) : Math.min(z[k], Math.max(0.5, ground.z[k] - 2));
        }
      }
    }
  }
  return { ...ground, z };
}

let soon = 0;
function again(wait = 160): void {
  clearTimeout(soon);
  soon = window.setTimeout(start, wait);
}

function start(): void {
  flows = river(state.rain, 3, state.rock, facts.km2, facts.shares[state.speed]);
  flows.length = Math.min(flows.length, Math.max(48, flows.findLastIndex((q) => q > 0.2) + 2));
  const first = flows.findIndex((q) => q > 1);
  frames = [];
  order += 1;
  worker?.terminate();
  worker = null;
  drawRiver();
  if (first < 0) {
    [from, until] = [0, 24 * 3600];
    state.t = from;
    told();
    return;
  }
  const last = flows.findLastIndex((q) => q > 1);
  from = first * STEP;
  until = Math.min(last + 3, flows.length + 2) * STEP;
  state.t = from;
  state.playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.addEventListener("message", ({ data }: MessageEvent<Frame>) => {
    if (data.n !== order) return;
    frames.push(data);
    if (data.done) {
      if (!state.playing && state.t === from) state.t = peak() + 3600;
      if (map.drawn.length === 0) before = wet(data);
      told();
    }
  });
  const [r, c] = facts.mouth;
  const inlet = [-1, 0, 1].map((k) => (r + k) * facts.cols + c);
  worker.postMessage({ n: order, ground: shaped(), inlet, flows, from, until, every: EVERY } satisfies Order);
  told();
}
const peak = () => (flows.indexOf(Math.max(...flows)) + 0.5) * STEP;
const wet = (f: Frame) => (f.deepest?.reduce((n, d) => n + (d > 0.05 ? 1 : 0), 0) ?? 0) * 9e-4;

function drawRiver(): void {
  const most = Math.max(20, ...flows);
  const long = flows.length;
  const d = `M0 ${HIGH}${flows.map((q, i) => `L${((i + 0.5) / long) * WIDE} ${HIGH - (q / most) * (HIGH - 8)}`).join("")}L${WIDE} ${HIGH}Z`;
  bed.setAttribute("d", d);
  ran.setAttribute("d", d);
}

/* ---------------------------------------------------------------- telling */
const strong = (words: string) => el("strong", {}, words);
/** A sentence with some of its words in bold: "it is {deep} here". */
function sentence(into: HTMLElement, words: string): void {
  into.replaceChildren(...words.split(/[{}]/).map((w, i) => (i % 2 ? strong(w) : w)));
}

let said = "";
function told(): void {
  const water = (runoff(state.rain, state.rock) * facts.km2) / 1000;
  const last = frames.at(-1);
  const wholly = last?.done ? last : null;
  const words =
    water < 0.05
      ? say(
          `لو نزل على الجبال {${number(state.rain)} مم} من المطر، تشربها الأرض كلها، ولا يخرج من الوادي سيل.`,
          `If {${state.rain} mm} of rain falls on the mountains, the ground drinks all of it, and no flood leaves the wadi.`,
        )
      : say(
          `لو نزل على الجبال {${number(state.rain)} مم} من المطر في ثلاث ساعات، ينزل إلى نويبع {${number(water, water < 10 ? 1 : 0)} مليون متر مكعب}، وتبلغ ذروتها بعد {${hours(peak())}}.`,
          `If {${state.rain} mm} of rain falls on the mountains in three hours, {${number(water, water < 10 ? 1 : 0)} million m³} of water comes down to Nuweiba, and peaks after {${hours(peak())}}.`,
        );
  if (words !== said) sentence(headline, (said = words));

  if (map.pin) {
    const i = Math.floor(map.pin.r) * facts.cols + Math.floor(map.pin.c);
    if (ground.sea[i]) sentence(place, say("هذا المكان في البحر.", "This place is in the sea."));
    else if (water < 0.05) sentence(place, say("يبقى هذا المكان {جافًا}.", "This place stays {dry}."));
    else if (!wholly) {
      const seen = frames.find((f) => f.depth[i] > 2);
      sentence(
        place,
        seen
          ? say(
              `يصل الماء إلى هذا المكان بعد {${hours(seen.t)}}.`,
              `Water reaches this place after {${hours(seen.t)}}.`,
            )
          : say("يُحسب السيل الآن…", "Working out the flood…"),
      );
    } else {
      const [deep, when] = [wholly.deepest?.[i] ?? 0, wholly.arrived?.[i] ?? Number.NaN];
      sentence(
        place,
        Number.isNaN(when)
          ? say("لا يصل السيل إلى هذا المكان.", "The flood does not reach this place.")
          : say(
              `يصل الماء إلى هذا المكان بعد {${hours(when)}} من بداية المطر، ويرتفع إلى {${number(deep, 1)} متر}.`,
              `Water reaches this place {${hours(when)}} after the rain begins, and rises to {${number(deep, 1)} m}.`,
            ),
      );
    }
  }
  if (wholly && water >= 0.05) {
    const now = wet(wholly);
    const more = map.drawn.length > 0 && before !== null ? now - before : null;
    sentence(
      total,
      more === null
        ? say(`يغمر السيل {${number(now, 1)} كم²}.`, `The flood covers {${number(now, 1)} km²}.`)
        : say(
            `يغمر السيل {${number(now, 1)} كم²}، ${more > 0 ? "أكثر" : "أقل"} بمقدار {${number(Math.abs(more), 2)}} مما كان قبل ما رسمته.`,
            `The flood covers {${number(now, 1)} km²}, {${number(Math.abs(more), 2)}} ${more > 0 ? "more" : "less"} than before you drew.`,
          ),
    );
  } else total.replaceChildren();
  play.replaceChildren(
    svg(
      "svg",
      { viewBox: "0 0 24 24", "aria-hidden": "true" },
      svg("path", { d: state.playing ? "M7 5h4v14H7zM13 5h4v14h-4z" : "M8 5v14l11-7z" }),
    ),
  );
  play.setAttribute("aria-label", state.playing ? say("إيقاف", "Pause") : say("تشغيل", "Play"));
  clean.hidden = map.drawn.length === 0;
}

let then = 0;
function tick(now: number): void {
  const dt = Math.min(100, now - then);
  then = now;
  const last = frames.at(-1);
  if (state.playing && last) {
    // Twenty hours of water in about half a minute, and never ahead of what has been worked out.
    state.t = Math.min(state.t + dt * 2.4, last.t, until);
    if (last.done && state.t >= until - 1) {
      state.playing = false;
      told();
    }
  }
  const k = frames.findIndex((f) => f.t >= state.t);
  const [b, a] = k < 0 ? [last ?? null, last ?? null] : [frames[k], frames[k - 1] ?? null];
  const mix = b && a && b !== a ? (state.t - a.t) / (b.t - a.t) : 1;
  map.water(
    state.t <= from ? null : (a?.depth ?? null),
    state.t <= from ? null : (b?.depth ?? null),
    Math.min(1, Math.max(0, mix)),
  );
  map.draw();
  const x = (state.t / (flows.length * STEP)) * WIDE;
  line.setAttribute("x1", String(x));
  line.setAttribute("x2", String(x));
  clip.setAttribute("width", String(Math.max(0, x)));
  if (document.activeElement !== scrub) scrub.value = String(((state.t - from) / (until - from || 1)) * 1000);
  clock.textContent = say(`${hours(state.t)} من بداية المطر`, `${hours(state.t)} after the rain began`);
  requestAnimationFrame(tick);
}

/* ---------------------------------------------------------------- choices */
function choices<T extends string>(label: string, of: [T, string][], now: T, set: (v: T) => void): HTMLElement {
  const name = `c${Math.random().toString(36).slice(2)}`;
  return el(
    "fieldset",
    {},
    el("legend", {}, label),
    ...of.map(([value, words]) => {
      const input = el("input", { type: "radio", name, value, checked: value === now, onchange: () => set(value) });
      return el("label", {}, input, el("span", {}, words));
    }),
  );
}
const clean = el(
  "button",
  {
    type: "button",
    class: "clean",
    hidden: true,
    onclick: () => {
      map.drawn = [];
      again(0);
    },
  },
  say("امسح ما رسمته", "Clear what I drew"),
);

/* ---------------------------------------------------------------- hands on the map */
const held = new Map<number, { x: number; y: number }>();
let drawing: { r: number; c: number }[] | null = null;
let moved = 0;
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  held.set(e.pointerId, { x: e.clientX, y: e.clientY });
  moved = 0;
  if (state.tool !== "pin" && held.size === 1) {
    drawing = [map.cell(e.clientX, e.clientY)];
    map.drawn.push({ kind: state.tool, path: drawing });
  } else if (drawing) {
    map.drawn.pop();
    drawing = null;
  }
});
canvas.addEventListener("pointermove", (e) => {
  const was = held.get(e.pointerId);
  if (!was) return;
  const now = { x: e.clientX, y: e.clientY };
  if (drawing) {
    const p = map.cell(now.x, now.y);
    const q = drawing.at(-1) as { r: number; c: number };
    if (Math.hypot(p.r - q.r, p.c - q.c) > 1) drawing.push(p);
  } else if (held.size === 1) map.move(now.x - was.x, now.y - was.y);
  else {
    const other = [...held].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const gap = (p: { x: number; y: number }) => Math.hypot(p.x - other.x, p.y - other.y);
      map.zoom(gap(now) / Math.max(1, gap(was)), (now.x + other.x) / 2, (now.y + other.y) / 2);
    }
  }
  moved += Math.hypot(now.x - was.x, now.y - was.y);
  held.set(e.pointerId, now);
});
const lift = (e: PointerEvent) => {
  if (!held.delete(e.pointerId)) return;
  if (drawing) {
    if (drawing.length < 2) map.drawn.pop();
    else again(0);
    drawing = null;
  } else if (moved < 6 && e.type === "pointerup") {
    const p = map.cell(e.clientX, e.clientY);
    if (p.r >= 0 && p.r < facts.rows && p.c >= 0 && p.c < facts.cols)
      map.pin = { r: Math.floor(p.r), c: Math.floor(p.c) };
  }
  told();
};
canvas.addEventListener("pointerup", lift);
canvas.addEventListener("pointercancel", lift);
canvas.addEventListener(
  "wheel",
  (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    map.zoom(Math.exp(-e.deltaY / 200), e.clientX, e.clientY);
  },
  { passive: false },
);
canvas.addEventListener("keydown", (e) => {
  const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
  if (!step || !map.pin) return;
  e.preventDefault();
  const by = e.shiftKey ? 5 : 1;
  map.pin = {
    r: Math.min(facts.rows - 1, Math.max(0, map.pin.r + step[0] * by)),
    c: Math.min(facts.cols - 1, Math.max(0, map.pin.c + step[1] * by)),
  };
  told();
});

/* ---------------------------------------------------------------- the page */
const other = el(
  "a",
  { href: `?lang=${language === "ar" ? "en" : "ar"}`, lang: language === "ar" ? "en" : "ar", class: "other" },
  language === "ar" ? "English" : "العربية",
);
const nearer = (by: number, label: string, d: string) =>
  el(
    "button",
    { type: "button", "aria-label": label, onclick: () => map.zoom(by) },
    svg(
      "svg",
      { viewBox: "0 0 24 24", "aria-hidden": "true" },
      svg("path", { d, fill: "none", stroke: "currentColor", "stroke-width": 2.4 }),
    ),
  );

page.replaceChildren(
  el(
    "main",
    {},
    el(
      "section",
      { class: "stage" },
      canvas,
      el(
        "div",
        { class: "land" },
        el("header", {}, el("p", { class: "name" }, say("سيل", "Sayl")), other),
        headline,
        el(
          "div",
          { class: "hands" },
          gauge(facts, state.rain, (mm) => {
            state.rain = mm;
            again();
          }),
          el(
            "div",
            { class: "picks" },
            choices(
              say("الأرض قبل المطر", "The ground before the rain"),
              [
                ["78", say("عطشى", "Thirsty")],
                ["85", say("عادية", "Ordinary")],
                ["92", say("مشبعة", "Soaked")],
              ],
              "85",
              (v) => {
                state.rock = Number(v);
                again(0);
              },
            ),
            choices(
              say("سرعة الماء في الوادي", "How fast the wadi runs"),
              [
                ["1.3", say("بطيئة", "Slow")],
                ["2.0", say("متوسطة", "Likely")],
                ["3.0", say("سريعة", "Fast")],
              ],
              "2.0",
              (v) => {
                state.speed = v;
                again(0);
              },
            ),
            choices(
              say("يدك على الخريطة", "Your hand on the map"),
              [
                ["pin", say("تعلّم مكانًا", "Marks a place")],
                ["wall", say("تبني جسرًا ترابيًا", "Builds a bank")],
                ["ditch", say("تحفر مجرى", "Digs a channel")],
              ],
              "pin",
              (v) => {
                state.tool = v;
                canvas.dataset.tool = v;
              },
            ),
          ),
        ),
      ),
      el(
        "div",
        { class: "sea" },
        place,
        total,
        clean,
        el(
          "div",
          { class: "zoom" },
          nearer(1.5, say("تقريب", "Zoom in"), "M12 5v14M5 12h14"),
          nearer(1 / 1.5, say("إبعاد", "Zoom out"), "M5 12h14"),
        ),
      ),
      el("div", { class: "time" }, play, el("div", { class: "strip", dir: "ltr" }, strip, scrub), clock),
    ),
    proof(facts),
  ),
);

const small = matchMedia("(max-width: 860px)");
function lay(): void {
  const box = canvas.getBoundingClientRect();
  map.inset = small.matches
    ? { left: 0, right: 0, top: 12, bottom: 12 }
    : { left: Math.min(430, box.width * 0.34), right: Math.min(260, box.width * 0.16), top: 20, bottom: 120 };
  map.fit();
}
new ResizeObserver(lay).observe(canvas);
lay();
void map.load(`${base}data/fan.webp`);
start();
requestAnimationFrame(tick);
