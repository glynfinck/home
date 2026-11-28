import { expect, test } from "@playwright/test";

// The fullscreen viewer is one delegated listener in the site layout. About has
// no images, so this injects two triggers shaped like <Figure>'s
// output into a real page and drives the viewer with touch and taps.

test("image viewer opens, moves between images and closes", async ({
  page,
}) => {
  await page.goto("/about");
  // Let the streamed page settle so React does not replace the injection
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    const pixel =
      "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
    for (const name of ["one", "two"]) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.lightbox = "";
      button.dataset.lightboxSrc = `${pixel}#${name}`;
      button.dataset.lightboxAlt = name;
      button.setAttribute("aria-label", `View image fullscreen: ${name}`);
      button.textContent = name;
      document.body.prepend(button);
    }
  });

  await page.getByRole("button", { name: "View image fullscreen: two" }).tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("1 / 2")).toBeVisible();
  // The page underneath must not scroll while it is open
  expect(
    await page.evaluate(() => document.documentElement.style.overflow),
  ).toBe("hidden");

  await dialog.getByRole("button", { name: "Show image 2: one" }).tap();
  await expect(dialog.getByText("2 / 2")).toBeVisible();

  // A tap on the image itself closes it
  await dialog.locator("figure img").tap();
  await expect(dialog).toBeHidden();
  expect(
    await page.evaluate(() => document.documentElement.style.overflow),
  ).toBe("");

  // ✕ closes too
  await page.getByRole("button", { name: "View image fullscreen: one" }).tap();
  await dialog.getByRole("button", { name: "Close" }).tap();
  await expect(dialog).toBeHidden();
});
