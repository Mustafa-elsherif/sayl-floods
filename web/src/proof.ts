import type { Facts } from "./ground.ts";
import { el, svg } from "./html.ts";
import { number, say } from "./say.ts";

interface Trace {
  volume: number;
  events: {
    before: string;
    after: string;
    lighter: boolean;
    degrees: number[];
    contrast: number[];
    inside: number;
    fan: number;
  }[];
}
type Pair = [before: string, after: string, contrast: number, rank: number, rain: number];
const base = import.meta.env.BASE_URL;
const repo = "https://github.com/Mustafa-elsherif/sayl-floods";
const months: Record<string, [string, string]> = {
  "2026-11-12": ["أكتوبر ٢٠٢٦", "October 2026"],
  "2020-03-16": ["مارس ٢٠٢٠", "March 2020"],
  "2021-11-16": ["نوفمبر ٢٠٢١", "November 2021"],
  "2023-03-16": ["مارس ٢٠٢٣", "March 2023"],
};
const named = (day: string) => say(...(months[day] ?? [day, day]));

/** What the page can show for itself, and what it cannot. */
export function proof(facts: Facts): HTMLElement {
  const box = el("div", { class: "proof" });
  const seen = el("div", {
    class: "traces",
    tabindex: 0,
    role: "group",
    "aria-label": say("أربعة سيول من الفضاء", "Four floods from space"),
  });
  const shown = el("input", {
    type: "checkbox",
    role: "switch",
    checked: true,
    onchange: () => seen.classList.toggle("bare", !shown.checked),
  });
  const charts = el("div", { class: "charts" });
  box.append(
    el(
      "section",
      {},
      el("h2", {}, say("أربعة سيول لم يرها النموذج", "Four floods the model had never seen")),
      el(
        "p",
        {},
        say(
          "لا يعرف النموذج إلا الأرض، وقد قيست من الفضاء بين ٢٠١١ و٢٠١٥. وهذه سيول جرت بعدها بسنوات، كما صوّرها القمر الصناعي: ما تغيّر بين آخر صورة صافية قبل السيل وأول صورة صافية بعده. الخط البرتقالي سيل يرسمه النموذج وحده، من مليون متر مكعب.",
          "All the model knows is the ground, as it was measured from space between 2011 and 2015. These floods ran years later. The pictures show what changed between the last clear satellite picture before each flood and the first one after it. The orange line is a flood of a million cubic metres that the model draws by itself.",
        ),
      ),
      el("label", { class: "switch" }, shown, el("span", {}, say("أظهر سيل النموذج", "Show the model's flood"))),
      seen,
    ),
    el("section", {}, el("h2", {}, say("هل هي مصادفة؟", "Could it be chance?")), charts),
    rare(facts),
    limits(),
    el(
      "footer",
      {},
      el(
        "p",
        {},
        say("أنجزه مصطفى الشريف. ", "Made by Mustafa ElSherif. "),
        el("a", { href: repo }, say("الشفرة والطريقة كاملة", "The code and the whole method")),
      ),
      el(
        "p",
        {},
        say(
          "الأرض من Copernicus DEM، والصور من Sentinel-2 (بيانات كوبرنيكوس المعدلة ٢٠٢٠–٢٠٢٥)، والمطر من NASA POWER.",
          "Heights from Copernicus DEM (© DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA). Pictures contain modified Copernicus Sentinel data 2020–2025. Rain from NASA POWER.",
        ),
      ),
    ),
  );
  const read = <T>(name: string): Promise<T> =>
    fetch(`${base}data/${name}.json`).then((r) => r.json() as Promise<T>);
  void Promise.all([read<Trace>("trace"), read<Pair[]>("scan")]).then(([trace, scan]) => {
    seen.append(
      ...trace.events.map((e) =>
        el(
          "figure",
          {},
          el(
            "div",
            { class: "sky" },
            el("img", {
              src: `${base}data/trace-${e.after}.webp`,
              width: 456,
              height: 617,
              loading: "lazy",
              alt: say(
                `تغيّر الأرض حول سيل ${named(e.after)}: خطان داكنان من فم الوادي إلى البحر`,
                `The change of the ground around the flood of ${named(e.after)}: two dark lines from the mouth of the wadi to the sea`,
              ),
            }),
            el("img", {
              src: `${base}data/model.webp`,
              width: 456,
              height: 617,
              loading: "lazy",
              alt: "",
              class: "model",
            }),
          ),
          el(
            "figcaption",
            {},
            el("strong", {}, named(e.after)),
            " ",
            say(
              `${number(e.inside * 100)}٪ مما ${e.lighter ? "ابيضّ" : "اسودّ"} يقع تحت سيل النموذج، وهو ${number(e.fan * 100)}٪ من المكان.${e.lighter ? " كان هذا أكبرها، وقد جفّ طميه قبل الصورة التالية فصار أفتح." : ""}`,
              `${Math.round(e.inside * 100)}% of what became ${e.lighter ? "lighter" : "darker"} lies under the model's flood, which is ${Math.round(e.fan * 100)}% of the place.${e.lighter ? " This was the greatest of them. Its silt had dried before the next clear picture, and dry silt is light." : ""}`,
            ),
          ),
        ),
      ),
    );
    charts.append(turned(trace), years(scan, trace));
  });
  return box;
}

/** The ground under the model's flood, and under the same flood turned about the mouth. */
function turned(trace: Trace): HTMLElement {
  const [W, H, L, B] = [520, 300, 46, 34];
  const all = trace.events.flatMap((e) => e.contrast);
  const [low, high] = [Math.min(...all) * 1.12, Math.max(0.012, ...all)];
  const x = (d: number) => L + ((d + 40) / 80) * (W - L - 12);
  const y = (c: number) => 14 + ((high - c) / (high - low)) * (H - B - 14);
  const lines = trace.events.map((e, i) =>
    svg(
      "g",
      { class: `line l${i}` },
      svg("path", { d: e.degrees.map((d, k) => `${k ? "L" : "M"}${x(d)} ${y(e.contrast[k])}`).join("") }),
      svg("circle", { cx: x(0), cy: y(e.contrast[e.degrees.indexOf(0)]), r: 5 }),
      svg("text", { x: x(0) + 11, y: y(e.contrast[e.degrees.indexOf(0)]) + 5 }, named(e.after)),
    ),
  );
  return el(
    "figure",
    {},
    el(
      "figcaption",
      {},
      el("strong", {}, say("أدر السيل قليلًا فيضيع الأثر.", "Turn the flood a little, and the trace is lost.")),
      " ",
      say(
        "كم تغيّرت الأرض تحت سيل النموذج مقارنةً بما حوله، حين يدور حول فم الوادي. في السيول الأربعة يبلغ التغيّر أقصاه حيث وضعه النموذج بالضبط.",
        "How much the ground changed under the model's flood beside its surroundings, as the flood is turned about the mouth of the wadi. For all four the change is greatest exactly where the model put it.",
      ),
    ),
    svg(
      "svg",
      {
        viewBox: `0 0 ${W} ${H}`,
        role: "img",
        "aria-label": say("أربعة منحنيات أدناها عند الصفر", "Four curves, each lowest at zero degrees"),
      },
      svg("line", { x1: L, x2: W - 12, y1: y(0), y2: y(0), class: "zero" }),
      ...[-40, -20, 0, 20, 40].map((d) => svg("text", { x: x(d), y: H - 10, class: "mid" }, `${number(d)}°`)),
      svg("text", { x: L - 6, y: y(0) + 4, class: "end" }, "0"),
      svg("text", { x: L - 6, y: y(-0.06) + 4, class: "end" }, say("أكثر", "more")),
      ...lines,
    ),
  );
}

/** Every pair of clear pictures in a row, from 2017 to 2025. */
function years(scan: Pair[], trace: Trace): HTMLElement {
  const [W, H, L, B] = [520, 300, 46, 34];
  const time = (d: string) => Date.parse(d);
  const [a, b] = [Date.parse("2017-01-01"), Date.parse("2026-01-01")];
  const x = (d: string) => L + ((time(d) - a) / (b - a)) * (W - L - 12);
  const [low, high] = [Math.min(...scan.map((p) => p[2])) * 1.1, Math.max(...scan.map((p) => p[2]))];
  const y = (c: number) => 14 + ((high - c) / (high - low)) * (H - B - 14);
  const events = new Set(trace.events.map((e) => e.after));
  const dots = scan
    .toSorted((p, q) => Number(events.has(p[1])) - Number(events.has(q[1])) || p[4] - q[4])
    .map((p) => {
      const flood = events.has(p[1]);
      const kind = flood ? "flood" : p[4] >= 4 ? "wet" : "dry";
      return svg(
        "g",
        { class: `dot ${kind}` },
        svg("circle", { cx: x(p[1]), cy: y(p[2]), r: flood ? 6 : kind === "wet" ? 4 : 2.4 }),
        flood && svg("text", { x: x(p[1]) + 10, y: y(p[2]) + 5 }, named(p[1])),
      );
    });
  return el(
    "figure",
    {},
    el(
      "figcaption",
      {},
      el("strong", {}, say("تسع سنوات من الصور.", "Nine years of pictures.")),
      " ",
      say(
        `كل نقطة صورتان صافيتان متتاليتان، وعددها ${number(scan.length)}. الأزرق ما نزل بين صورتيه أربعة مليمترات من المطر أو أكثر في يوم. مجرى الوادي يتغير لونه قليلًا كل عام، لذلك لا يكفي الرسم الأول وحده. النقطتان الرماديتان في الأسفل غيوم، والزرقاء في ٢٠١٨ سيل تحت غيوم متفرقة.`,
        `Each dot is two clear pictures in a row, ${number(scan.length)} in all. Blue ones had four millimetres of rain or more in a day between them. The bed of the wadi changes its shade a little all year, so the first chart alone would not be enough. The two grey dots far below are clouds, and the blue one in 2018 is a flood under broken clouds.`,
      ),
    ),
    svg(
      "svg",
      {
        viewBox: `0 0 ${W} ${H}`,
        role: "img",
        "aria-label": say(
          "نقاط قرب الصفر، وتحتها نقاط قليلة منها السيول",
          "Dots near zero, with a few far below them, the floods among them",
        ),
      },
      svg("line", { x1: L, x2: W - 12, y1: y(0), y2: y(0), class: "zero" }),
      ...[2018, 2020, 2022, 2024].map((v) =>
        svg("text", { x: x(`${v}-01-01`), y: H - 10, class: "mid" }, String(v)),
      ),
      svg("text", { x: L - 6, y: y(0) + 4, class: "end" }, "0"),
      svg("text", { x: L - 6, y: y(low * 0.6) + 4, class: "end" }, say("أغمق", "darker")),
      ...dots,
    ),
  );
}

function rare({ rain }: Facts): HTMLElement {
  const [W, H, L, B] = [1060, 260, 62, 30];
  const most = Math.max(...rain.years.map(([, mm]) => mm)) * 1.08;
  const wide = (W - L) / rain.years.length;
  const y = (mm: number) => 8 + (1 - mm / most) * (H - B - 8);
  return el(
    "section",
    {},
    el("h2", {}, say("كم مرة ينزل مطر كهذا؟", "How often does it rain like that?")),
    el(
      "p",
      {},
      say(
        `أكثر الأيام مطرًا في كل عام منذ ١٩٨٢، على ${number(rain.years.length)} عامًا. يُقدّر مطر يوم يأتي مرة كل عشر سنوات بنحو ${number(rain.mm[2])} مم، ومرة كل خمسين سنة بنحو ${number(rain.mm[4])} مم (بين ${number(rain.low[4])} و${number(rain.high[4])}). السجل متوسط مساحات واسعة، فقد ينزل على وادٍ واحد أضعاف ذلك.`,
        `The wettest day of each year since 1982, ${rain.years.length} years of them. A day that comes once in ten years brings about ${number(rain.mm[2])} mm, and one that comes once in fifty about ${number(rain.mm[4])} mm (between ${number(rain.low[4])} and ${number(rain.high[4])}). The record is an average over wide areas, so one valley may get several times as much.`,
      ),
    ),
    svg(
      "svg",
      {
        viewBox: `0 0 ${W} ${H}`,
        class: "bars",
        role: "img",
        "aria-label": say(
          "أكثر أيام كل عام مطرًا، وأكثرها ديسمبر ٢٠١٦",
          "The wettest day of each year. The wettest of all was in December 2016",
        ),
      },
      ...rain.years.map(([year, mm], i) =>
        svg(
          "g",
          {},
          svg("title", {}, `${year}: ${mm} mm`),
          svg("path", { d: `M${L + i * wide + 2} ${H - B}V${y(mm)}h${wide - 4}V${H - B}z` }),
        ),
      ),
      ...rain.years.flatMap(([year], i) =>
        year % 10 === 0 ? [svg("text", { x: L + (i + 0.5) * wide, y: H - 8, class: "mid" }, String(year))] : [],
      ),
      ...[10, 20, 30, 40].map((mm) =>
        svg(
          "g",
          { class: "level" },
          svg("line", { x1: L, x2: W, y1: y(mm), y2: y(mm) }),
          svg("text", { x: L - 8, y: y(mm) + 4, class: "end" }, say(`${number(mm)} مم`, `${mm} mm`)),
        ),
      ),
    ),
  );
}

function limits(): HTMLElement {
  const no = [
    [
      "ليس إنذارًا.",
      "لا يعرف ما يحدث الآن في السماء. إن سمعت تحذيرًا من السيول فاتبع الجهات الرسمية، وابتعد عن مجاري الأودية.",
      "It is not a warning.",
      "It does not know what is happening in the sky now. If you hear a warning of floods, follow the authorities and stay out of the beds of wadis.",
    ],
    [
      "كمية الماء تقدير واسع.",
      "الأرض العطشى والمشبعة تعطيان من المطر نفسه كميتين تختلفان خمس مرات. جرّب ذلك بنفسك.",
      "How much water comes is a wide guess.",
      "Thirsty ground and soaked ground turn the same thirty millimetres into amounts that are five times apart. Try it above.",
    ],
    [
      "لم يقس أحد عمق هذه السيول.",
      "تقول الصور أين جرى الماء، ولا تقول كم ارتفع. الأعماق والأوقات هنا حساب لم يُختبر.",
      "Nobody measured how deep these floods were.",
      "The pictures say where the water ran, and not how high it stood. The depths and times here are calculations that have not been tested.",
    ],
    [
      "السدود ليست فيه.",
      "تستطيع سدود الوادي وبحيراته أن تحجز نحو ٣٣ مليون متر مكعب كما تقول وزارة الري، وحجزت ١٣ مليونًا في أكتوبر ٢٠٢٦. لا يحسب النموذج شيئًا منها، ولا يعرف سورًا ولا عبّارة.",
      "The dams are not in it.",
      "The dams and lakes of the wadi can hold about 33 million cubic metres, says the ministry of irrigation, and held 13 million in October 2026. The model counts none of that, and knows no wall and no culvert.",
    ],
  ];
  return el(
    "section",
    {},
    el("h2", {}, say("ما لا يعرفه", "What it does not know")),
    el(
      "dl",
      {},
      ...no.flatMap(([a, b, c, d]) => [el("div", {}, el("dt", {}, say(a, c)), el("dd", {}, say(b, d)))]),
    ),
  );
}
