import { expect, test, type Page } from "@playwright/test";

// The Experience page's rows on a phone, on the records in supabase/seed.sql:
// an address opens its row, one row is open at a time, and the row that was
// asked for ends up below the navbar rather than behind it or off the screen.

// In main: while the page still streams in, React can hold a second copy outside it.
const row = (page: Page, slug: string) => page.locator(`main #${slug}`);

async function isOpenInView(page: Page, slug: string) {
  await expect(row(page, slug)).toHaveAttribute("open", "");
  await expect(page.locator("details[open]")).toHaveCount(1);
  await expect
    .poll(async () => (await row(page, slug).boundingBox())!.y, { message: `${slug} in view` })
    .toBeGreaterThanOrEqual(56);
  const { y } = (await row(page, slug).boundingBox())!;
  expect(y).toBeLessThan(page.viewportSize()!.height - 56);
}

test("an address opens the record it names", async ({ page }) => {
  await page.goto("/experience#robot");
  await isOpenInView(page, "robot");
});

test("rows open one at a time, and a job links to what was built there", async ({ page }) => {
  await page.goto("/experience");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("details[open]")).toHaveCount(0);

  await row(page, "faster-builds").locator("summary").tap();
  await isOpenInView(page, "faster-builds");

  await row(page, "first-job").locator("summary").tap();
  await isOpenInView(page, "first-job");

  await row(page, "first-job").getByRole("link", { name: "Builds in minutes" }).tap();
  await expect(page).toHaveURL(/#faster-builds$/);
  await isOpenInView(page, "faster-builds");
});

test("the page fits the screen with a row open", async ({ page }) => {
  await page.goto("/experience#faster-builds");
  await isOpenInView(page, "faster-builds");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});
