import { expect, test, type Page } from "@playwright/test";

// The visitor chat on a phone, on supabase/seed.sql, which has it open to
// everyone. With no gateway key a stand-in answers (lib/chat/model.ts).

async function open(page: Page, path = "/") {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  // The home page has a box in the button's place.
  const box = page.getByRole("region", { name: "Ask me about my work" });
  const button = path === "/" ? box.getByRole("button", { name: "ask me about my work" }) : page.getByRole("button", { name: "Ask glyn.dev" });
  await button.tap();
  const chat = page.getByRole("dialog", { name: "Ask glyn.dev" });
  await expect(chat).toHaveAttribute("data-phase", "open");
  return chat;
}

test("a question is answered with a card, and following it closes the window", async ({ page }) => {
  const chat = await open(page);
  await chat.getByLabel("Your question").fill("what did you do with robotics");
  await chat.getByRole("button", { name: "Send" }).tap();

  await expect(chat.getByText("Search")).toBeVisible();
  const card = chat.getByRole("region", { name: "projects/recycling-robot" });
  await expect(card).toBeVisible();
  // The stand-in also names a record that doesn't exist.
  await expect(chat.getByText("not-a-record")).toHaveCount(0);

  await card.getByRole("link", { name: "/projects/recycling-robot" }).tap();
  await expect(page).toHaveURL(/\/projects\/recycling-robot$/);
  await expect(chat).toHaveCount(0);

  // It is still there on the next page.
  await page.getByRole("button", { name: "Ask glyn.dev" }).tap();
  await expect(page.getByRole("region", { name: "projects/recycling-robot" })).toBeVisible();
});

test("one spinner turns while an answer is on its way", async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/chat", async (route) => {
    await held;
    await route.continue();
  });
  const chat = await open(page);
  await chat.getByLabel("Your question").fill("what did you do with robotics");
  await chat.getByRole("button", { name: "Send" }).tap();

  // Its four characters sit side by side and one shows. On two lines it looks like two spinners.
  const spinner = chat.getByRole("status").locator(".chat-spin");
  await expect(spinner).toHaveCount(1);
  const lines = await spinner.evaluate((el) => {
    const text = document.createRange();
    text.selectNodeContents(el.firstElementChild!);
    return new Set([...text.getClientRects()].map((r) => Math.round(r.top))).size;
  });
  expect(lines).toBe(1);

  answer();
  await expect(spinner).toHaveCount(0);
});

test("lines of code scroll sideways in their card, not the window", async ({ page }) => {
  // No test asks GitHub for a file, so the answer that shows one is made up.
  const wide = `export const deal = ${"chores, ".repeat(30)}`;
  const events = [
    { type: "step", id: "a", tool: "Open", about: "glynfinck/home/lib/deal.ts" },
    { type: "result", id: "a", text: "Read all 9 lines", opened: "github/glynfinck/home" },
    { type: "text", text: "It deals them out." },
    { type: "card", card: { card: "code", id: "github/glynfinck/home", path: "lib/deal.ts", from: 8, lines: ["<b>not bold</b>", wide], href: "https://github.com/glynfinck/home/blob/c0/lib/deal.ts#L8-L9" } },
    { type: "end", outcome: "answered" },
  ];
  await page.route("**/api/chat", (route) =>
    route.fulfill({ contentType: "application/x-ndjson", body: events.map((e) => `${JSON.stringify(e)}\n`).join("") }),
  );
  const chat = await open(page);
  await chat.getByLabel("Your question").fill("how does it work");
  await chat.getByRole("button", { name: "Send" }).tap();

  const card = chat.getByRole("region", { name: "lib/deal.ts" });
  await expect(card.getByText("<b>not bold</b>")).toBeVisible();
  await expect(card.getByRole("link", { name: "glynfinck/home" })).toHaveAttribute("href", /#L8-L9$/);
  await expect(chat.getByText("read 1 file")).toBeVisible();

  const code = card.getByLabel("Lines 8 to 9");
  expect(await code.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await chat.getByRole("log").evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  const stopped = await code.evaluate((el) => {
    const move = new Event("touchmove", { bubbles: true, cancelable: true });
    el.dispatchEvent(move);
    return move.defaultPrevented;
  });
  expect(stopped).toBe(false);
});

test("it fills the screen, and the page behind it is out of reach", async ({ page }) => {
  const chat = await open(page);
  const { width, height } = page.viewportSize()!;
  expect(await chat.boundingBox()).toEqual({ x: 0, y: 0, width, height });
  const behind = page.getByRole("link", { name: "View projects", includeHidden: true });
  const reachable = () => behind.evaluate((el) => !el.closest("[inert]"));
  expect(await reachable()).toBe(false);

  // Smaller text in a field makes iOS zoom the page in.
  const size = await chat.getByLabel("Your question").evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size).toBeGreaterThanOrEqual(16);

  // Its contents can't slide up inside it, which a hidden overflow lets the browser do.
  expect(await chat.evaluate((el) => ((el.scrollTop = 40), el.scrollTop))).toBe(0);

  await chat.getByRole("button", { name: "Close" }).tap();
  await expect(chat).toHaveCount(0);
  await expect.poll(reachable).toBe(true);
});

/** What the browser still draws of the page the chat covers. */
const drawnBehind = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter((el) => !el.closest(".chat-root") && getComputedStyle(el).visibility !== "hidden")
      .map((el) => el.tagName),
  );

/** Puts a pretend iPhone keyboard under the page. Only the visual viewport hears of one. */
async function withKeyboard(page: Page) {
  await page.evaluate(() => {
    const view = window.visualViewport!;
    const now = { height: view.height, offsetTop: 0 };
    Object.defineProperty(view, "height", { get: () => now.height });
    Object.defineProperty(view, "offsetTop", { get: () => now.offsetTop });
    view.addEventListener("keyboard", (event) => {
      Object.assign(now, (event as CustomEvent).detail);
      view.dispatchEvent(new Event("resize"));
      view.dispatchEvent(new Event("scroll"));
    });
  });
  const { height } = page.viewportSize()!;
  return (keys: number, offsetTop = 0) =>
    page.evaluate(
      (detail) => void window.visualViewport!.dispatchEvent(new CustomEvent("keyboard", { detail })),
      { height: height - keys, offsetTop },
    );
}

test("the keyboard moves the prompt line up and down, and never the window", async ({ page }) => {
  const chat = await open(page, "/projects");
  const { width, height } = page.viewportSize()!;
  const keyboard = await withKeyboard(page);
  const input = chat.getByLabel("Your question");
  const log = chat.getByRole("log");
  const foot = () => chat.locator("form").evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
  const whole = { x: 0, y: 0, width, height };

  // iOS slides the page for a field that is tapped, but not for one focused this way.
  await page.evaluate(() => {
    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (options) {
      if (this instanceof HTMLInputElement) document.body.dataset.still = String(options?.preventScroll);
      focus.call(this, options);
    };
  });
  await input.tap();
  await expect(input).toBeFocused();
  await expect(page.locator("body")).toHaveAttribute("data-still", "true");

  await keyboard(300);
  await expect.poll(foot).toBe(height - 300);
  expect(await chat.boundingBox()).toEqual(whole);
  // The cursor is hidden on the way, and back once there.
  await expect.poll(() => input.evaluate((el) => el.style.caretColor)).toBe("");
  // All of the conversation can still be scrolled to.
  const clear = await log.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
    const said = el.firstElementChild!.getBoundingClientRect().bottom;
    return Math.round(document.querySelector('[role="dialog"] form')!.getBoundingClientRect().top - said);
  });
  expect(clear).toBeGreaterThanOrEqual(0);

  // These keep it up.
  await chat.getByRole("button", { name: "/ commands" }).tap();
  await expect(input).toBeFocused();
  const menu = (await chat.getByRole("group", { name: "Commands and pages" }).locator("..").boundingBox())!;
  expect(menu.y).toBeGreaterThanOrEqual(0);

  // Down without waiting for word of it, which iOS sends late, and up again the same way.
  await input.evaluate((el) => el.blur());
  await expect.poll(foot).toBe(height);
  await keyboard(0);
  await input.tap();
  await expect.poll(foot).toBe(height - 300);
  await keyboard(300);

  // If iOS slides its view all the same, the window goes there in one move.
  await keyboard(300, 40);
  await expect.poll(async () => (await chat.boundingBox())!.y).toBe(40);
  await input.evaluate((el) => el.blur());
  await keyboard(0);
  await expect.poll(() => chat.boundingBox()).toEqual(whole);
});

test("the prompt can be tapped again after any way the keyboard was closed", async ({ page }) => {
  const chat = await open(page, "/projects");
  const { height } = page.viewportSize()!;
  const keyboard = await withKeyboard(page);
  const input = chat.getByLabel("Your question");
  const foot = () => chat.locator("form").evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
  /** How the prompt was last focused. iOS slides the page if it isn't this way. */
  const still = () => page.evaluate(() => document.body.dataset.still);
  await page.evaluate(() => {
    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (options) {
      if (this instanceof HTMLInputElement) document.body.dataset.still = String(options?.preventScroll);
      focus.call(this, options);
    };
  });
  const tapped = async () => {
    await page.evaluate(() => void delete document.body.dataset.still);
    await input.tap();
    await expect(input).toBeFocused();
    expect(await still()).toBe("true");
    await keyboard(300);
    await expect.poll(foot).toBe(height - 300);
  };
  await tapped();

  // Chrome's Done, and going to another app: the page loses the focus and the prompt keeps it.
  await input.evaluate((el) => {
    document.hasFocus = () => false;
    el.dispatchEvent(new FocusEvent("blur"));
  });
  await expect(input).not.toBeFocused();
  await keyboard(0);
  await expect.poll(foot).toBe(height);
  await tapped();

  // Without a word.
  await keyboard(0);
  await expect.poll(foot).toBe(height);
  await expect(input).toBeFocused();
  await tapped();
});

test("with the keyboard up, the page behind neither moves nor shows", async ({ page }) => {
  const chat = await open(page);
  const keyboard = await withKeyboard(page);
  // WebKit has no Touch constructor, so a plain event stands in for a finger. Whether it is cancelled is what counts.
  const drag = (name: string) =>
    page.evaluate((name) => {
      const log = document.querySelector<HTMLElement>('[role="log"]')!;
      const on = { log, prompt: document.querySelector('[role="dialog"] [aria-label="Your question"]')!, page: document.body }[name]!;
      on.dispatchEvent(new Event("touchstart", { bubbles: true, cancelable: true }));
      const move = new Event("touchmove", { bubbles: true, cancelable: true });
      on.dispatchEvent(move);
      return { stopped: move.defaultPrevented, top: log.scrollTop, end: log.scrollHeight - log.clientHeight };
    }, name);

  // Nothing to scroll yet.
  expect((await drag("log")).end).toBe(0);
  expect((await drag("log")).stopped).toBe(true);

  // The keyboard is see-through, so the page isn't drawn at all.
  await expect.poll(() => drawnBehind(page)).toEqual([]);

  // Room for a few lines, as above a keyboard.
  await chat.getByLabel("Your question").tap();
  await keyboard(page.viewportSize()!.height - 300);
  await expect.poll(async () => (await drag("log")).end).toBeGreaterThan(2);
  await chat.getByRole("log").evaluate((el) => (el.scrollTop = 0));

  // The conversation scrolls, and from either end there is always something to scroll.
  const first = await drag("log");
  expect(first.end).toBeGreaterThan(2);
  expect(first).toMatchObject({ stopped: false, top: 1 });
  await chat.getByRole("log").evaluate((el) => (el.scrollTop = el.scrollHeight));
  const last = await drag("log");
  expect(last.stopped).toBe(false);
  expect(last.top).toBeLessThan(last.end);
  expect((await drag("prompt")).stopped).toBe(true);
  expect((await drag("page")).stopped).toBe(true);

  await chat.getByRole("button", { name: "Close" }).tap();
  await expect(chat).toHaveCount(0);
  await expect(page.getByRole("link", { name: "View projects" })).toBeVisible();
  const after = await page.evaluate(() => {
    const move = new Event("touchmove", { bubbles: true, cancelable: true });
    document.body.dispatchEvent(move);
    return move.defaultPrevented;
  });
  expect(after).toBe(false);
});

test("the page behind is hidden without the opening animation too", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await expect.poll(() => drawnBehind(page)).toEqual([]);
});

test("one question is marked, whether by the keys or the mouse", async ({ page }) => {
  const chat = await open(page);
  const list = chat.getByRole("group", { name: "Try one of these" });
  const marked = list.locator("[data-selected]");
  await chat.getByLabel("Your question").focus();
  const second = (await list.getByRole("button").nth(1).boundingBox())!;
  await page.mouse.move(second.x + 20, second.y + 8);
  await page.mouse.move(second.x + 24, second.y + 10);
  await expect(marked).toHaveCount(1);
  await expect(marked).toContainText("2.");

  // The mouse is still on the second.
  await page.keyboard.press("ArrowDown");
  await expect(marked).toHaveCount(1);
  await expect(marked).toContainText("3.");
  const colours = await list.getByRole("button").evaluateAll((all) => all.map((el) => getComputedStyle(el).color));
  expect(colours[1]).toBe(colours[0]);
  expect(colours[2]).not.toBe(colours[0]);
});

test("commands work without the AI", async ({ page }) => {
  let asked = 0;
  await page.route("**/api/chat", (route) => {
    asked += 1;
    return route.fulfill({ status: 429, json: { refused: "day" } });
  });
  const chat = await open(page);
  const input = chat.getByLabel("Your question");

  await input.fill("hello");
  await input.press("Enter");
  await expect(chat.getByText("reached its limit for today")).toBeVisible();
  await expect(chat.getByRole("region", { name: "contact" })).toBeVisible();
  expect(asked).toBe(1);

  await input.fill("/");
  await chat.getByRole("button", { name: "/experience" }).tap();
  await chat.getByRole("button", { name: "Builds in minutes" }).tap();
  await expect(chat.getByRole("region", { name: "experience/faster-builds" })).toContainText("55 minutes");
  expect(asked).toBe(1);
});

test("at the end of a page the button leaves the footer's links clear", async ({ page }) => {
  await page.goto("/projects");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const button = page.getByRole("button", { name: "Ask glyn.dev" });
  const footer = (await page.locator("footer").boundingBox())!;
  await expect
    .poll(async () => {
      const { y, height } = (await button.boundingBox())!;
      return y + height;
    })
    .toBeLessThanOrEqual((await page.locator("footer").boundingBox())!.y);
  expect(footer.height).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test("the home page starts with the chat, and scrolling hands it to the corner", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const box = page.getByRole("region", { name: "Ask me about my work" });
  const button = page.getByRole("button", { name: "Ask glyn.dev" });

  // All of it on the first screen, inside the page's margins, and no second way in.
  const { x, y, width, height } = (await box.boundingBox())!;
  const screen = page.viewportSize()!;
  expect(y + height).toBeLessThanOrEqual(screen.height);
  expect(x).toBeGreaterThanOrEqual(24);
  expect(x + width).toBeLessThanOrEqual(screen.width - 24);
  await expect(button).toBeHidden();

  // As the box leaves, its square goes and the button comes, in the corner from the start.
  const square = box.getByText(">", { exact: true });
  await expect(square).toBeVisible();
  await page.evaluate(() => {
    const places = new Set<string>();
    Object.assign(window, { places });
    const look = () => {
      const button = document.querySelector<HTMLElement>("[data-chat-button]")!;
      const { x, y } = button.getBoundingClientRect();
      if (getComputedStyle(button).visibility === "visible") places.add(`${Math.round(x)} ${Math.round(y)}`);
      requestAnimationFrame(look);
    };
    look();
    const { bottom } = document.querySelector("[data-ask-box]")!.getBoundingClientRect();
    scrollTo(0, bottom - 120);
  });
  await expect(button).toBeVisible();
  await expect(square).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { places: Set<string> }).places.size)).toBe(1);

  await page.evaluate(() => scrollTo(0, 0));
  await expect(button).toBeHidden();
  await expect(square).toBeVisible();
});

test("a question picked on the home page opens the window with it, and there is a way back", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const box = page.getByRole("region", { name: "Ask me about my work" });
  await box.getByRole("button", { name: "what have you built with kdb+?" }).tap();

  const chat = page.getByRole("dialog", { name: "Ask glyn.dev" });
  await expect(chat.getByText("what have you built with kdb+?")).toBeVisible();
  // Reading the answer comes first, so no keyboard.
  await expect(chat.getByLabel("Your question")).not.toBeFocused();

  // Closed, it is the box again.
  await chat.getByRole("button", { name: "Close" }).tap();
  await expect(chat).toHaveCount(0);
  await expect(box).toBeVisible();
  await box.getByRole("button", { name: "back to our conversation" }).tap();
  await expect(chat.getByText("what have you built with kdb+?")).toBeVisible();
});

test("a press on the box opens the chat above the keyboard, and the line never turns back on its way", async ({ page }) => {
  // Once before, so that its code is here. A press that has to wait for that brings no keyboard.
  const chat = await open(page);
  await chat.getByRole("button", { name: "Close" }).tap();
  await expect(chat).toHaveCount(0);

  const { width, height } = page.viewportSize()!;
  // Known only from when the browser's bars were folded away. The page was taller, and the keyboard covered more of it.
  await page.evaluate((kept) => localStorage.setItem("glyn-keyboard", kept), `${width}x${height + 90}:368`);
  const keyboard = await withKeyboard(page);
  const box = page.getByRole("region", { name: "Ask me about my work" });
  /** Notes where the window's line is in each frame, until it is asked for them. */
  const watch = async () => {
    await page.evaluate(() => {
      const seen: number[] = [];
      Object.assign(window, { seen });
      const look = () => {
        const line = document.querySelector(".chat-line");
        if (line) seen.push(line.getBoundingClientRect().top);
        if ((window as unknown as { seen: number[] }).seen === seen) requestAnimationFrame(look);
      };
      look();
    });
    return () =>
      page.evaluate(() => {
        const { seen } = window as unknown as { seen: number[] };
        Object.assign(window, { seen: null });
        const steps = seen.slice(1).map((at, i) => at - seen[i]);
        return { up: steps.some((by) => by < -1), down: steps.some((by) => by > 1) };
      });
  };

  // Not on the line itself: the box's words are part of the press.
  const words = (await box.getByText("This is an AI").boundingBox())!;
  const line = (await box.getByRole("button", { name: "ask me about my work" }).boundingBox())!;
  const opened = await watch();
  await page.touchscreen.tap(words.x + 40, words.y + 10);
  await expect(chat.getByLabel("Your question")).toBeFocused();
  await expect(chat).toHaveAttribute("data-phase", "open");
  await keyboard(300);
  const foot = () => chat.locator("form").evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
  await expect.poll(foot).toBe(height - 300);
  expect((await chat.locator(".chat-line").boundingBox())!.y).toBeLessThan(line.y);
  expect(await opened()).toEqual({ up: true, down: false });
  // Both are kept.
  expect(await page.evaluate(() => localStorage.getItem("glyn-keyboard"))).toBe(`${width}x${height}:300 ${width}x${height + 90}:368`);

  const closed = await watch();
  await chat.getByRole("button", { name: "Close" }).tap();
  await expect(chat).toHaveCount(0);
  expect(await closed()).toEqual({ up: false, down: true });
});

test("word of the keyboard bends the way of a window that is still opening", async ({ page }) => {
  const chat = await open(page);
  await chat.getByRole("button", { name: "Close" }).tap();
  await expect(chat).toHaveCount(0);
  const { width, height } = page.viewportSize()!;
  await page.evaluate((kept) => localStorage.setItem("glyn-keyboard", kept), `${width}x${height}:260`);
  await withKeyboard(page);

  // The window is held where it is, however fast this machine draws.
  const seen = await page.evaluate(async (height) => {
    const frame = () => new Promise(requestAnimationFrame);
    document.querySelector<HTMLElement>("[data-ask-line]")!.click();
    const window = document.querySelector<HTMLElement>(".chat-window")!;
    while (window.dataset.phase !== "opening" || !window.getAnimations().length) await frame();
    const moving = window.getAnimations();
    for (const animation of moving) animation.pause();
    await frame();
    const keys = () => parseFloat(window.style.getPropertyValue("--keys"));
    visualViewport!.dispatchEvent(new CustomEvent("keyboard", { detail: { height: height - 300 } }));
    const seen = [keys()];
    for (let i = 0; i < 120 && keys() !== 300; i++) {
      await frame();
      seen.push(keys());
    }
    for (const animation of moving) animation.play();
    return seen;
  }, height);
  // Not at once, which would be a jump, and there before the window is.
  expect(seen[0]).toBe(260);
  expect(seen.at(-1)).toBe(300);
  expect(seen).toEqual([...seen].sort((a, b) => a - b));
  await expect.poll(() => chat.locator("form").evaluate((el) => Math.round(el.getBoundingClientRect().bottom))).toBe(height - 300);
});

test("to full screen and back the prompt line and the buttons go straight there, and what was read stays", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const chat = await open(page, "/projects");
  await chat.getByRole("button", { name: "/ commands" }).click();
  await chat.getByLabel("Your question").fill("/help");
  await chat.getByLabel("Your question").press("Enter");
  await expect(chat.locator("[data-turn]")).toHaveCount(1);
  const places = () =>
    chat.evaluate((window) =>
      [".chat-window", ".chat-line", "[data-turn]", "[aria-label=Close]"].map((part) => {
        const el = part === ".chat-window" ? window : window.querySelector(part)!;
        const { left, top, right, bottom } = el.getBoundingClientRect();
        return [left, top, right, bottom].map(Math.round);
      }),
    );
  const start = await places();

  /** Where the line's two ends and the Close button are on the way, held still at each of these moments. */
  const way = (name: string) =>
    chat.evaluate(async (window, name) => {
      const frame = () => new Promise(requestAnimationFrame);
      window.querySelector<HTMLElement>(`[aria-label="${name}"]`)!.click();
      while (window.dataset.sizing === undefined) await frame();
      const moving = window.getAnimations({ subtree: true }).filter((animation) => animation.playState === "running");
      for (const animation of moving) animation.pause();
      const line = window.querySelector(".chat-line")!;
      const shut = window.querySelector("[aria-label=Close]")!;
      const seen = [0, 60, 120, 180, 240, 300, 359].map((at) => {
        for (const animation of moving) animation.currentTime = at;
        const { left, right } = line.getBoundingClientRect();
        return { left: Math.round(left), right: Math.round(right), close: Math.round(shut.getBoundingClientRect().left) };
      });
      // The page behind is still there to be seen.
      const behind = document.documentElement.dataset.chat;
      for (const animation of moving) animation.finish();
      while (window.dataset.sizing !== undefined) await frame();
      return { lefts: seen.map((at) => at.left), rights: seen.map((at) => at.right), close: seen.map((at) => at.close), behind };
    }, name);

  const there = await way("Full screen");
  const full = await places();
  expect(full[0]).toEqual([0, 0, 1280, 720]);
  expect(there.behind).toBeUndefined();
  for (const [ends, part, end] of [[there.lefts, 1, 0], [there.rights, 1, 2], [there.close, 3, 0]] as const) {
    expect(Math.abs(ends[0] - start[part][end])).toBeLessThanOrEqual(1);
    expect(Math.abs(ends.at(-1)! - full[part][end])).toBeLessThanOrEqual(1);
    expect(ends).toEqual([...ends].sort((a, b) => b - a));
  }

  const back = await way("Smaller window");
  expect(await places()).toEqual(start);
  for (const ends of [back.lefts, back.rights, back.close]) expect(ends).toEqual([...ends].sort((a, b) => a - b));
});

test("closing, the window has become the box before it goes", async ({ page }) => {
  const chat = await open(page);
  // At once: the page scrolls smoothly on its own, and the box would still be on its way.
  await page.evaluate(() => scrollTo({ top: 120, behavior: "instant" }));

  // Held still when it has got there and only its fading is left.
  const far = await chat.evaluate(async (window) => {
    window.querySelector<HTMLElement>("button[aria-label=Close]")!.click();
    while (window.dataset.phase !== "closing") await new Promise(requestAnimationFrame);
    const box = document.querySelector<HTMLElement>("[data-ask-box]")!;
    const moving = document.getAnimations().filter(({ effect }) => {
      const { target } = effect as KeyframeEffect;
      return target && (window.contains(target) || box.contains(target));
    });
    for (const animation of moving) {
      animation.pause();
      animation.currentTime = 0.8 * 420;
    }
    const apart = (a: Element, b: Element) => {
      const [one, other] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
      return Math.max(...(["top", "right", "bottom", "left"] as const).map((side) => Math.abs(one[side] - other[side])));
    };
    const seen = {
      edge: apart(window, box),
      line: apart(window.querySelector(".chat-line")!, box.querySelector("[data-ask-line]")!),
      words: getComputedStyle(box.querySelector("p")!).opacity,
      window: getComputedStyle(window).backgroundColor,
    };
    for (const animation of moving) animation.play();
    return seen;
  });
  expect(far.edge).toBeLessThanOrEqual(1);
  expect(far.line).toBeLessThanOrEqual(1);
  expect(far.words).toBe("1");
  expect(far.window).toBe("rgba(0, 0, 0, 0)");
  await expect(chat).toHaveCount(0);
});
