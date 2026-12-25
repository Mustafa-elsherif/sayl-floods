import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

async function open(page: Page, language = "en"): Promise<string[]> {
  const wrong: string[] = [];
  page.on("pageerror", (e) => wrong.push(String(e)));
  page.on("console", (m) => m.type() === "error" && wrong.push(m.text()));
  await page.goto(`/?lang=${language}`);
  await expect(page.locator("h1")).not.toBeEmpty();
  return wrong;
}

test("more rain brings more water, and none brings none", async ({ page }) => {
  const wrong = await open(page);
  const rain = page.getByRole("slider", { name: "Rain on the mountains" });
  await expect(page.locator("h1")).toContainText("30 mm");
  await rain.focus();
  await rain.press("Home");
  await expect(page.locator("h1")).toContainText("no flood leaves the wadi");
  await expect(page.locator(".place")).toContainText("stays dry");
  for (let i = 0; i < 15; i++) await rain.press("ArrowRight");
  await expect(page.locator("h1")).toContainText("2.5 million m³");
  expect(wrong).toEqual([]);
});

test("the flood reaches the marked place, and says when and how deep", async ({ page }) => {
  await open(page);
  await expect(page.locator(".place")).toContainText("after the rain begins, and rises to", { timeout: 80_000 });
  await expect(page.locator(".total")).toContainText("km²");
});

test("a bank across the mouth keeps the water off part of the fan", async ({ page }, info) => {
  await open(page);
  // Less water is worked out sooner.
  const rain = page.getByRole("slider", { name: "Rain on the mountains" });
  await rain.focus();
  for (let i = 0; i < 12; i++) await rain.press("ArrowLeft");
  await expect(page.locator(".total")).toContainText("covers", { timeout: 80_000 });
  await page.getByRole("radio", { name: "Builds a bank" }).check();
  const map = page.locator("canvas");
  await map.scrollIntoViewIfNeeded();
  const box = (await map.boundingBox())!;
  // From the mouth towards the south branch, in shares of the screen.
  const [from, to] =
    info.project.name === "computer"
      ? [
          { x: 0.5, y: 0.31 },
          { x: 0.52, y: 0.42 },
        ]
      : [
          { x: 0.45, y: 0.4 },
          { x: 0.47, y: 0.6 },
        ];
  await page.mouse.move(box.x + box.width * from.x, box.y + box.height * from.y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * to.x, box.y + box.height * to.y, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "Clear what I drew" })).toBeVisible();
  await expect(page.locator(".total")).toContainText("than before you drew", { timeout: 80_000 });
  await page.getByRole("button", { name: "Clear what I drew" }).click();
  await expect(page.getByRole("button", { name: "Clear what I drew" })).toBeHidden();
});

test("the mark can be moved with the keyboard", async ({ page }) => {
  await open(page);
  await page.locator("canvas").focus();
  for (let i = 0; i < 16; i++) await page.keyboard.press("Shift+ArrowRight");
  await expect(page.locator(".place")).toContainText("in the sea");
});

test("the three floods are shown with the model, and without it", async ({ page }) => {
  await open(page);
  const shown = page.getByRole("switch", { name: "Show the model's flood" });
  await shown.scrollIntoViewIfNeeded();
  await expect(page.locator(".traces figure")).toHaveCount(3);
  await expect(page.locator(".model").first()).toBeVisible();
  await page.getByText("Show the model's flood").click();
  await expect(page.locator(".model").first()).toBeHidden();
  await expect(shown).not.toBeChecked();
});

for (const language of ["en", "ar"]) {
  test(`everyone can use it, in ${language}`, async ({ page }) => {
    const wrong = await open(page, language);
    await expect(page.locator("html")).toHaveAttribute("dir", language === "ar" ? "rtl" : "ltr");
    await expect(page.locator(".charts svg")).toHaveCount(2);
    const found = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(found.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(wrong).toEqual([]);
  });
}
