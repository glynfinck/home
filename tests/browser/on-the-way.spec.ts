import { expect, test, type Page } from "@playwright/test";

// What a tap on a link shows while its page is on its way (lib/on-the-way.ts).

/** Nothing is fetched ahead, and every page takes its time. Counts the pages asked for. */
async function slowly(page: Page, ms: number) {
  const asked: string[] = [];
  await page.route("**/*", async (route) => {
    const headers = route.request().headers();
    if (headers["next-router-prefetch"]) return route.abort();
    if (headers["rsc"]) {
      asked.push(new URL(route.request().url()).pathname);
      await new Promise((done) => setTimeout(done, ms));
    }
    await route.continue().catch(() => {});
  });
  return asked;
}

test("a slow page shows its skeleton from the tap, and two taps ask for it once", async ({ page }) => {
  const asked = await slowly(page, 1500);
  await page.goto("/about");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "Projects" }).evaluate((link: HTMLElement) => {
    link.click();
    link.click();
  });

  const skeleton = page.locator("[data-on-the-way]");
  await expect(skeleton).toBeVisible({ timeout: 1000 });
  await expect(page).toHaveURL(/\/about$/);
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole("heading", { level: 1, name: "Selected work" })).toBeVisible();
  await expect(skeleton).toHaveCount(0);
  expect(asked.filter((path) => path === "/projects")).toHaveLength(1);
});
