type Child = Node | string | null | undefined | false;
type Given = Record<string, string | number | boolean | ((e: never) => void) | undefined>;

/** An element, its attributes and what is in it. Text is always text. */
export function el<K extends keyof HTMLElementTagNameMap>(
  name: K,
  given: Given = {},
  ...inside: Child[]
): HTMLElementTagNameMap[K] {
  const made = document.createElement(name);
  put(made, given, inside);
  return made;
}
export function svg(name: string, given: Given = {}, ...inside: Child[]): SVGElement {
  const made = document.createElementNS("http://www.w3.org/2000/svg", name);
  put(made, given, inside);
  return made;
}
function put(made: Element, given: Given, inside: Child[]): void {
  for (const [k, v] of Object.entries(given)) {
    if (v === undefined || v === false) continue;
    if (typeof v === "function") made.addEventListener(k.slice(2), v as EventListener);
    else made.setAttribute(k, v === true ? "" : String(v));
  }
  made.append(...inside.filter((c): c is Node | string => c !== null && c !== undefined && c !== false));
}
