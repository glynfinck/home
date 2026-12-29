import { expect, test, type Page } from "@playwright/test";

// The search palette on a phone. Two iOS Safari problems are covered here:
//
// - The dialog's scroll lock (react-remove-scroll, inside Radix Dialog)
//   cancelled most swipes on the results, so the list wouldn't scroll. It
//   judges a swipe by its first touchmove and cancels one with no vertical
//   part, or a sideways one, which is how a real swipe often starts on iOS.
// - The keyboard covers the bottom of a dialog sized in viewport units, since
//   iOS shrinks only the visual viewport when it opens.
//
// WebKit has no Touch constructor, so the swipe is a plain touchmove event:
// with no coordinates it reads as a zero-length first move, which is one of
// the cases the lock used to cancel.

// Enough results that the list overflows at any phone height.
const items = Array.from({ length: 24 }, (_, i) => ({
  id: `p${i}`,
  group: i < 8 ? "Posts" : i < 16 ? "Research" : "Projects",
  title: `Result number ${i + 1}`,
  subtitle: "A subtitle long enough to truncate on a narrow phone screen",
  href: `/blog/result-${i + 1}`,
  keywords: [],
}));

async function openPalette(page: Page) {
  await page.route("**/api/search-index", (route) =>
    route.fulfill({ json: { items } }),
  );
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Search" }).first().tap();
  await expect(page.getByText("Result number 1", { exact: true })).toBeVisible();
}

/** Whether a first touchmove on `selector` gets cancelled. */
function firstMoveCancelled(page: Page, selector: string) {
  return page.evaluate((selector) => {
    const target = document.querySelector(selector)!;
    target.dispatchEvent(new Event("touchstart", { bubbles: true }));
    const move = new Event("touchmove", { bubbles: true, cancelable: true });
    target.dispatchEvent(move);
    target.dispatchEvent(new Event("touchend", { bubbles: true }));
    return move.defaultPrevented;
  }, selector);
}

test("search results scroll by touch, and the page behind stays locked", async ({
  page,
}) => {
  await openPalette(page);

  const overflows = await page.evaluate(() => {
    const list = document.querySelector("[cmdk-list]")!;
    return list.scrollHeight > list.clientHeight;
  });
  expect(overflows).toBe(true);
  expect(await firstMoveCancelled(page, "[cmdk-item]")).toBe(false);

  // Outside the list, the lock still holds.
  expect(
    await firstMoveCancelled(page, "[cmdk-root] > div:last-child"),
  ).toBe(true);

  // With too few results to scroll, a swipe on the list is locked too.
  await page.getByRole("combobox").fill("number 24");
  await expect(page.locator("[cmdk-item]", { hasText: "Result number" })).toHaveCount(1);
  expect(await firstMoveCancelled(page, "[cmdk-item]")).toBe(true);
});

test("search palette stays above the keyboard", async ({ page }) => {
  await openPalette(page);

  // 16px or more, or iOS zooms the page in when the field is focused.
  const fontSize = await page
    .getByRole("combobox")
    .evaluate((input) => parseFloat(getComputedStyle(input).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(16);

  // Stand in for the keyboard: the visual viewport loses its bottom 330px and
  // Safari pans it down 80px to show the field.
  const visible = await page.evaluate(() => {
    const viewport = window.visualViewport!;
    const height = window.innerHeight - 330;
    Object.defineProperty(viewport, "height", { get: () => height });
    Object.defineProperty(viewport, "offsetTop", { get: () => 80 });
    viewport.dispatchEvent(new Event("resize"));
    return { top: 80, bottom: 80 + height };
  });

  const dialog = page.getByRole("dialog");
  await expect
    .poll(async () => {
      const box = (await dialog.boundingBox())!;
      return box.y >= visible.top && box.y + box.height <= visible.bottom;
    })
    .toBe(true);

  // The list gave way, and still scrolls.
  const listScrolls = await page.evaluate(() => {
    const list = document.querySelector("[cmdk-list]")!;
    return list.clientHeight > 40 && list.scrollHeight > list.clientHeight;
  });
  expect(listScrolls).toBe(true);
});
