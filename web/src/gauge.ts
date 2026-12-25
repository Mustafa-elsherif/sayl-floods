import type { Facts } from "./ground.ts";
import { el, svg } from "./html.ts";
import { number, say } from "./say.ts";

const [TOP, FOOT, HIGH] = [14, 306, 320];
export const MOST = 50;
const y = (mm: number) => FOOT - ((FOOT - TOP) * mm) / MOST;

/** A rain gauge. Its water is the control: pull it up and it rains more. */
export function gauge(facts: Facts, start: number, change: (mm: number) => void): HTMLElement {
  const water = svg("rect", { x: 9, width: 30, rx: 4, class: "gauge-water" });
  const skin = svg("ellipse", { cx: 24, rx: 15, ry: 3.4, class: "gauge-skin" });
  const ticks: SVGElement[] = [];
  for (let mm = 0; mm <= MOST; mm += 5) {
    const long = mm % 10 === 0;
    ticks.push(svg("line", { x1: 40, x2: long ? 50 : 46, y1: y(mm), y2: y(mm), class: "gauge-tick" }));
    if (long) ticks.push(svg("text", { x: 55, y: y(mm) + 4.5, class: "gauge-mm" }, number(mm)));
  }
  const rare = facts.rain.once_in
    .map((years, i) => ({ years, mm: facts.rain.mm[i] }))
    .filter(({ years }) => [2, 10, 50].includes(years))
    .map(({ years, mm }) =>
      svg(
        "g",
        { class: "gauge-rare" },
        svg("line", { x1: 9, x2: 39, y1: y(mm), y2: y(mm) }),
        svg("text", { x: 82, y: y(mm) + 4.5 }, say(`مرة كل ${number(years)} سنة`, `once in ${years} years`)),
      ),
    );
  const slide = el("input", {
    type: "range",
    min: 0,
    max: MOST,
    step: 1,
    value: start,
    "aria-label": say("المطر على الجبال، بالمليمتر", "Rain on the mountains, in millimetres"),
    oninput: () => set(Number(slide.value)),
  });
  const set = (mm: number) => {
    water.setAttribute("y", String(y(mm)));
    water.setAttribute("height", String(Math.max(0, FOOT - y(mm) + 4)));
    skin.setAttribute("cy", String(y(mm)));
    slide.setAttribute(
      "aria-valuetext",
      say(`${number(mm)} مليمتر`, `${mm} millimetres`),
    );
    change(mm);
  };
  const picture = svg(
    "svg",
    { viewBox: `0 0 190 ${HIGH}`, "aria-hidden": "true" },
    svg("path", { d: `M4 ${TOP - 10}h40l-4 8V${FOOT}a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5V${TOP - 2}z`, class: "gauge-glass" }),
    water,
    skin,
    ...ticks,
    ...rare,
  );
  const box = el("div", { class: "gauge", dir: "ltr" });
  box.append(picture, slide);
  // The whole tube can be pulled, not only the small handle that a range has.
  const pull = (e: PointerEvent) => {
    const seen = picture.getBoundingClientRect();
    const at = ((e.clientY - seen.top) / seen.height) * HIGH;
    const mm = Math.round(Math.min(MOST, Math.max(0, ((FOOT - at) / (FOOT - TOP)) * MOST)));
    if (Number(slide.value) !== mm) {
      slide.value = String(mm);
      set(mm);
    }
  };
  box.addEventListener("pointerdown", (e) => {
    box.setPointerCapture(e.pointerId);
    e.preventDefault();
    slide.focus({ preventScroll: true });
    pull(e);
  });
  box.addEventListener("pointermove", (e) => {
    if (box.hasPointerCapture(e.pointerId)) pull(e);
  });
  set(start);
  return box;
}
