export type Language = "ar" | "en";
const asked = new URLSearchParams(location.search).get("lang");
export const language: Language =
  asked === "ar" || asked === "en" ? asked : navigator.languages.some((l) => l.startsWith("ar")) ? "ar" : "en";
export const say = (ar: string, en: string): string => (language === "ar" ? ar : en);
const locale = language === "ar" ? "ar-EG" : "en-GB";
export const number = (n: number, digits = 0): string =>
  n.toLocaleString(locale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
/** Nine hours and a half, as people say it. */
export function hours(seconds: number): string {
  const minutes = Math.round(seconds / 600) * 10;
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  if (h === 0) return say(`${number(m)} دقيقة`, `${m} minutes`);
  if (language === "en") return `${h} h${m ? ` ${m} min` : ""}`;
  const whole = h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h <= 10 ? `${number(h)} ساعات` : `${number(h)} ساعة`;
  return m ? `${whole} و${number(m)} دقيقة` : whole;
}
