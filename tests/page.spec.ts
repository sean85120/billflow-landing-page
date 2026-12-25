import { expect, test, type Page } from "@playwright/test";
import { freightSubsidy, statementTotals } from "../src/pricing";

const amount = (text: string | null) => Number((text ?? "").replace(/[,%]/g, ""));

async function rows(page: Page) {
  return page.locator("[data-row]").evaluateAll((list) =>
    list.map((row) => {
      const read = (key: string) => row.querySelector(`[data-${key}]`)?.textContent ?? "";
      return [read("qty"), read("price"), read("ratio"), read("sum")];
    }),
  );
}

test("statement arithmetic follows the product's rules", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const lines = await rows(page);
  expect(lines).toHaveLength(9);
  let subtotal = 0;
  for (const [qty = "", price = "", ratio = "", sum = ""] of lines) {
    expect(amount(qty) * amount(price) * (amount(ratio) / 100)).toBeCloseTo(amount(sum), 5);
    subtotal += amount(sum);
  }
  const totals = statementTotals(subtotal);
  for (const [key, value] of Object.entries(totals)) {
    expect(amount(await page.locator(`[data-total="${key}"]`).textContent())).toBe(value);
  }
});

test("every slip line lands on a statement row", async ({ page }) => {
  await page.goto("/");
  const ids = (name: string) =>
    page
      .locator(`[data-${name}]`)
      .evaluateAll((els, key) => els.map((e) => e.getAttribute(key)), `data-${name}`);
  expect((await ids("line")).sort()).toEqual((await ids("row")).sort());
});

test("freight subsidy stops at 15 tons", () => {
  expect(freightSubsidy(12540).tons).toBeCloseTo(2.46);
  expect(freightSubsidy(12540).fee).toBe(984);
  expect(freightSubsidy(15000)).toEqual({ tons: 0, fee: 0 });
  expect(freightSubsidy(16200)).toEqual({ tons: 0, fee: 0 });
});

test("hero fills the statement and can be paused", async ({ page }) => {
  await page.goto("/");
  const total = page.locator('[data-total="subtotal"]');
  await expect(total).toHaveText("0");
  await expect(total).toHaveText("12,840", { timeout: 10_000 });
  await page.getByRole("button", { name: "暫停動畫" }).click();
  await page.waitForTimeout(300);
  const held = await total.textContent();
  await page.waitForTimeout(2500);
  expect(await total.textContent()).toBe(held);
  await page.getByRole("button", { name: "播放動畫" }).click();
  await expect(total).toHaveText("37,364", { timeout: 15_000 });
});

test("hero survives a resize across layouts", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await page.waitForTimeout(2500);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#stage").scrollIntoViewIfNeeded();
  await expect(page.locator('[data-total="subtotal"]')).toHaveText("12,840", { timeout: 10_000 });
});

test("resizing while paused keeps rows and totals in step", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const total = page.locator('[data-total="subtotal"]');
  await expect(total).toHaveText("12,840", { timeout: 10_000 });
  await page.getByRole("button", { name: "暫停動畫" }).click();
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(total).toHaveText("0");
  const colors = await page
    .locator("[data-row] td")
    .evaluateAll((cells) => [...new Set(cells.map((cell) => getComputedStyle(cell).color))]);
  expect(colors).toEqual(["rgba(0, 0, 0, 0)"]);
});

test("reduced motion shows the finished statement with no pause control", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator('[data-total="total"]')).toHaveText("39,232");
  await expect(page.locator(".motion-toggle")).toBeHidden();
});

test("weigh ticket and statement tabs respond", async ({ page }) => {
  await page.goto("/");
  await page.locator("#net").fill("9000");
  await expect(page.locator("[data-tons]")).toHaveText("6.00 噸");
  await expect(page.locator("[data-fee]")).toHaveText("2,400 元");
  const tab = page.getByRole("tab", { name: "客戶請款聯" });
  await tab.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "公司留底聯" })).toBeFocused();
  await expect(page.locator("#copy-1")).toHaveAttribute("data-depth", "0");
});

for (const width of [360, 768, 900, 1024, 1440]) {
  test(`no sideways scroll or missing assets at ${width}px`, async ({ page }) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("response", (res) => {
      if (res.status() >= 400) problems.push(res.url());
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const cta = page.locator(".hero .btn-light");
    await expect(cta).toBeInViewport();
    for (const image of await page.locator("main img").all()) {
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
        .toBeGreaterThan(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect(problems).toEqual([]);
  });
}

test("contact link is configured in the build", async ({ page }) => {
  await page.goto("/");
  for (const link of await page.getByRole("link", { name: "預約示範" }).all()) {
    expect(await link.getAttribute("href")).toMatch(/^(mailto:|https:\/\/)/);
  }
});
