import { devices, expect, test } from "@playwright/test";

// Temporary: opens and closes the search many times, each in a new browser
// context like the real test, and says what the browser did whenever it stays
// open. Not to be merged.

declare global {
  interface Window {
    probe: { log: string[]; beats: number; lastBeat: number };
  }
}

for (const [name, path] of [
  ["home 1", "/"],
  ["home 2", "/"],
  ["home 3", "/"],
  ["home 4", "/"],
  ["home 5", "/"],
  ["home 6", "/"],
  ["blog 1", "/blog"],
  ["blog 2", "/blog"],
] as const) {
  test(`probe ${name}`, async ({ browser }) => {
    test.setTimeout(280_000);
    const stuck: unknown[] = [];
    const errors: string[] = [];
    let tries = 0;
    for (; tries < 40; tries++) {
      try {
        const context = await browser.newContext({ ...devices["iPhone 13"], baseURL: "http://localhost:3000" });
        const page = await context.newPage();
        page.on("crash", () => errors.push(`${tries} crash`));
        await page.addInitScript(() => {
          window.probe = { log: [], beats: 0, lastBeat: 0 };
          for (const kind of ["animationstart", "animationend", "animationcancel", "keydown"])
            document.addEventListener(
              kind,
              (event) => {
                const at = event.target as HTMLElement;
                if (kind !== "keydown" && !at.dataset?.slot?.startsWith("dialog-")) return;
                window.probe.log.push(
                  `${Math.round(performance.now())} ${kind} ${at.dataset?.slot ?? at.tagName} ${(event as AnimationEvent).animationName ?? ""}`,
                );
                if (kind === "keydown")
                  setInterval(() => {
                    window.probe.beats++;
                    window.probe.lastBeat = Math.round(performance.now());
                  }, 100);
              },
              true,
            );
        });
        await page.goto(path);
        await page.getByRole("button", { name: "Search" }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await page.keyboard.press("Escape");
        const why = await page
          .getByRole("dialog")
          .waitFor({ state: "hidden", timeout: 4000 })
          .then(() => "", (error: Error) => error.message.split("\n")[0]);
        if (why) {
          // Nothing here waits inside the page, whose timers may be what stopped.
          const look = () =>
            page.evaluate(() => {
              const parts = [...document.querySelectorAll<HTMLElement>("[data-slot^=dialog-]")];
              return {
                now: Math.round(performance.now()),
                timeline: Math.round(Number(document.timeline.currentTime)),
                seen: document.visibilityState,
                beats: window.probe.beats,
                lastBeat: window.probe.lastBeat,
                parts: parts.map(
                  (part) =>
                    `${part.dataset.slot} ${part.dataset.state} ${getComputedStyle(part).animationName} [${part
                      .getAnimations()
                      .map((a) => `${(a as CSSAnimation).animationName} ${a.playState} ${a.startTime} ${a.currentTime} pending=${a.pending}`)}]`,
                ),
                log: window.probe.log,
              };
            });
          const first = await look();
          await new Promise((done) => setTimeout(done, 700));
          const second = await look();
          await page.screenshot();
          await new Promise((done) => setTimeout(done, 700));
          stuck.push({ tries, why, first, second, goneAfterPicture: (await page.getByRole("dialog").count()) === 0 });
        }
        await context.close();
      } catch (error) {
        errors.push(`${tries} ${(error as Error).message.split("\n")[0]}`);
        if (!browser.isConnected()) break;
      }
    }
    console.log(`PROBE ${name}: ${stuck.length} of ${tries} stayed open; errors ${JSON.stringify(errors)} ${JSON.stringify(stuck.slice(0, 2))}`);
  });
}
