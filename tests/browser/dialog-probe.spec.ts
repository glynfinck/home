import { expect, test } from "@playwright/test";

// Temporary: opens and closes the search many times and says what the browser
// did whenever it stays open. Not to be merged.

declare global {
  interface Window {
    probe: string[];
  }
}

for (const [name, path, painting] of [
  ["home 1", "/", false],
  ["home 2", "/", false],
  ["home 3", "/", false],
  ["home painting 1", "/", true],
  ["home painting 2", "/", true],
  ["blog 1", "/blog", false],
  ["blog 2", "/blog", false],
] as const) {
  test(`probe ${name}`, async ({ page }) => {
    test.setTimeout(240_000);
    const stuck: unknown[] = [];
    await page.addInitScript((painting) => {
      window.probe = [];
      for (const kind of ["animationstart", "animationend", "animationcancel", "keydown"])
        document.addEventListener(
          kind,
          (event) => {
            const at = event.target as HTMLElement;
            if (kind === "keydown" || at.dataset?.slot?.startsWith("dialog-"))
              window.probe.push(
                `${Math.round(performance.now())} ${kind} ${at.dataset?.slot ?? at.tagName} ${(event as AnimationEvent).animationName ?? ""}`,
              );
          },
          true,
        );
      if (painting) {
        const again = () => requestAnimationFrame(again);
        again();
      }
    }, painting);
    for (let i = 0; i < 40; i++) {
      await page.goto(path);
      await page.getByRole("button", { name: "Search" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      const closed = await page
        .getByRole("dialog")
        .waitFor({ state: "hidden", timeout: 3000 })
        .then(() => true, () => false);
      if (closed) continue;
      const seen = await page.evaluate(async () => {
        const dialog = document.querySelector<HTMLElement>("[role=dialog]");
        const look = () =>
          dialog?.getAnimations().map((a) => `${(a as CSSAnimation).animationName} ${a.playState} ${a.currentTime}`);
        const before = look();
        const name = dialog && getComputedStyle(dialog).animationName;
        const now = Math.round(performance.now());
        const frame = await Promise.race([
          new Promise<string>((done) => requestAnimationFrame(() => done("frame"))),
          new Promise<string>((done) => setTimeout(() => done("no frame in 1s"), 1000)),
        ]);
        await new Promise((done) => setTimeout(done, 300));
        return {
          now,
          state: dialog?.dataset.state,
          name,
          before,
          frame,
          after: look(),
          goneAfterFrame: !document.querySelector("[role=dialog]"),
          log: window.probe,
        };
      });
      stuck.push({ i, ...seen });
    }
    console.log(`PROBE ${name}: ${stuck.length} of 40 stayed open ${JSON.stringify(stuck.slice(0, 3))}`);
  });
}
