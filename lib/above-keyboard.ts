import { useLayoutEffect, type RefObject } from "react";

/** Covering more than this is a keyboard. Less is a browser's own bar. */
const BAR = 120;

/**
 * How much of the page the last keyboards covered, to rise with the next one
 * instead of after it. Each has the page's width and height with it, because it
 * isn't the same for both of a browser's states: with its bars folded away the
 * page goes on further behind the keyboard. "430x751:358 430x841:426".
 */
const KEPT = "glyn-keyboard";
function kept() {
  try {
    return (localStorage.getItem(KEPT) ?? "")
      .split(" ")
      .map((one) => one.split(/[x:]/).map(Number))
      .filter((one) => one.length === 3 && one.every((part) => part > 0));
  } catch {
    return [];
  }
}
function remembered(height: number) {
  const [near] = kept()
    .filter(([width]) => width === window.innerWidth)
    .sort((a, b) => Math.abs(a[1] - height) - Math.abs(b[1] - height));
  if (!near) return 0;
  // For a height not seen before: most of what a browser's bars take is at the
  // page's end. In Chrome on an iPhone it is 68 pixels of 90.
  const keys = Math.round(near[2] + (height - near[1]) * 0.75);
  return keys > BAR && keys < height * 0.75 ? keys : 0;
}
/**
 * What to rise by before there is word of a keyboard. An iPhone's word comes
 * late, so the first time it is about what one takes of the page, and rather
 * less than more: further up is the way the line is going already.
 */
const expected = (height: number) =>
  remembered(height) ||
  (CSS.supports("-webkit-touch-callout", "none") && height > window.innerWidth ? Math.round(height * 0.46) : 0);
function remember(height: number, keys: number) {
  const size = `${window.innerWidth}x${height}`;
  const others = kept()
    .map(([width, tall, covered]) => `${width}x${tall}:${covered}`)
    .filter((one) => !one.startsWith(`${size}:`));
  try {
    localStorage.setItem(KEPT, [`${size}:${keys}`, ...others.slice(0, 5)].join(" "));
  } catch {
    // Not allowed. The next one is waited for.
  }
}

/**
 * Keeps the end of a window that fills a phone's screen above its keyboard,
 * while `active`, without moving the window.
 *
 * iOS leaves the page as it is when the keyboard comes up. It only makes the
 * visual viewport smaller, and slides that down to a field it thinks is
 * covered. Following it with the window's own place and size looks bad: the
 * word comes late and in several parts, so everything in the window jumps, is
 * drawn again, and moves the field, which can make iOS slide once more. That
 * goes on with every key.
 *
 * So the window stays the size of the screen and only two things happen:
 *
 * - `--keys` on the window is how much of it the keyboard covers. `foot` is
 *   moved up by that in CSS, with a transition.
 * - `room`, at the end of `list`, gets that height, so the last lines can be
 *   scrolled clear of it. The list goes along with `foot`, frame by frame.
 *
 * iOS doesn't slide for a field focused from a script with `preventScroll`, so
 * a tap on `field` is turned into that. It takes a tap that moves the focus, so
 * `field` must not keep it once the keyboard has gone. In Chrome on an iPhone
 * it would: the keyboard's Done only takes the focus from the page.
 *
 * While the window opens or closes (`data-phase`), that alone moves it. It ends
 * above the keyboard, or starts there, by `--keys`. Two movements at once would
 * go up and down again. Word that comes while it opens bends its way.
 */
export function useAboveKeyboard(
  active: boolean,
  parts: {
    window: RefObject<HTMLElement | null>;
    field: RefObject<HTMLInputElement | null>;
    foot: RefObject<HTMLElement | null>;
    list: RefObject<HTMLElement | null>;
    room: RefObject<HTMLElement | null>;
    /** As tall as the page, also while the window isn't yet. */
    page: RefObject<HTMLElement | null>;
    /** Where the list should be scrolled to once `keys` pixels are covered, or undefined to keep its last line in view. */
    keep: RefObject<((keys: number) => number | undefined) | null>;
  },
) {
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const { window: box, field, foot, list, room, page } = {
      window: parts.window.current,
      field: parts.field.current,
      foot: parts.foot.current,
      list: parts.list.current,
      room: parts.room.current,
      page: parts.page.current,
    };
    if (!active || !viewport || !box || !field || !foot || !list || !room || !page) return;

    let keys = 0;
    let frame = 0;
    let sinking = 0;
    /** Whether a finger has taken the list over since. */
    let taken = false;
    /** Whether typing here is done on the screen. */
    let onScreen = remembered(page.offsetHeight) > 0;
    /** The page's height when the field got the focus, and when that was. */
    let whole = page.offsetHeight;
    let since = 0;
    let settling: ReturnType<typeof setTimeout> | undefined;
    let waiting: ReturnType<typeof setTimeout> | undefined;

    let opening = box.dataset.phase === "opening";
    /** Whether it has yet to start opening, when `--keys` can still be set for that. */
    let starting = opening;
    queueMicrotask(() => (starting = false));

    const zoomed = () => viewport.scale > 1.01;
    const closing = () => box.dataset.phase === "closing";
    /** How much of the page's end can't be seen. */
    const covered = () => Math.max(0, Math.round(page.offsetHeight - viewport.height));
    /** How far up the foot is drawn right now, part way through its transition. */
    const risen = () => -new DOMMatrixReadOnly(getComputedStyle(foot).transform).m42;
    /** What is covered with no keyboard up. One that is up now is on its way out: the search had it. */
    let least = covered() > BAR ? 0 : covered();

    function cover(to: number) {
      keys = to;
      box!.style.setProperty("--keys", `${to}px`);
    }

    /** On its way already, the window would jump if the end of that were elsewhere at once. */
    function bend(to: number) {
      const from = keys;
      const began = performance.now();
      const step = () => {
        const left = Math.max(0, 1 - (performance.now() - began) / 200);
        cover(to + (from - to) * left * left);
        if (left > 0) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    }

    function rise(to: number, opened = false) {
      if ((to === keys && !opened) || closing()) return;
      cancelAnimationFrame(frame);
      if (opening) {
        field!.style.caretColor = "transparent";
        if (starting) cover(to);
        else bend(to);
        return;
      }
      taken = false;
      const from = risen();
      const top = list!.scrollTop;
      const height = list!.clientHeight;
      const said = list!.scrollHeight - room!.offsetHeight;
      cover(to);
      // iOS draws the cursor itself, and leaves it behind while the line moves.
      field!.style.caretColor = "transparent";
      room!.style.height = `${Math.max(to, from)}px`;

      // Up only as far as the last line needs, down as far as there is to go.
      const last = to > from ? Math.min(to - from, Math.max(0, said - top - (height - to))) : to - from;
      const end = Math.max(0, said + to - height);
      const goal = Math.min(end, Math.max(0, parts.keep.current?.(to) ?? top + last));

      const step = () => {
        const now = risen();
        const done = Math.abs(now - to) < 0.5;
        const part = done || from === to ? 1 : (now - from) / (to - from);
        if (goal !== top && !taken) list!.scrollTop = top + (goal - top) * part;
        if (!done) {
          frame = requestAnimationFrame(step);
          return;
        }
        room!.style.height = `${to}px`;
        field!.style.caretColor = "";
      };
      step();
    }

    /** iOS can slide the view all the same. Once it has stopped, the window goes where it is. */
    function settle() {
      clearTimeout(settling);
      settling = setTimeout(() => {
        if (zoomed() || closing()) return;
        const slid = keys > BAR ? Math.max(0, Math.round(viewport!.offsetTop)) : 0;
        box!.style.setProperty("--slid", `${slid}px`);
      }, 160);
    }

    function onResize() {
      if (zoomed() || closing()) return;
      const now = covered();
      const typing = document.activeElement === field;
      // Of something else: the page itself, as a browser's bars unfold.
      if (opening && !(typing && now > BAR)) return;
      clearTimeout(waiting);
      // Late word of a keyboard that is already leaving.
      if (!typing && now > BAR) return;
      if (!typing) least = now;
      else if (now > BAR) {
        onScreen = true;
        // A browser's bars can move as the keyboard comes, so it is kept by the height it was expected from.
        if (page!.offsetHeight === whole || performance.now() - since < 1500) remember(whole, now);
      }
      rise(now);
      settle();
    }

    function onFocus(event: Event) {
      if (event.target !== field) return;
      cancelAnimationFrame(sinking);
      whole = page!.offsetHeight;
      since = performance.now();
      if (!zoomed()) riseWithKeyboard();
    }
    function riseWithKeyboard() {
      const now = covered();
      const to = now > BAR ? now : expected(whole);
      if (!to) return;
      rise(to);
      // No keyboard after all: there is a real one.
      clearTimeout(waiting);
      waiting = setTimeout(() => rise(covered()), 1200);
    }

    function onBlur(event: FocusEvent) {
      const to = event.relatedTarget;
      if (to === field) {
        // About to be focused by a tap. This way iOS leaves the view where it is.
        field!.focus({ preventScroll: true });
      } else if (event.target === field) {
        // The word that the keyboard has gone comes after it has. Not before
        // the press that took the focus is over: it can be on Close, and the
        // window folds back from where it is.
        clearTimeout(waiting);
        cancelAnimationFrame(sinking);
        sinking = requestAnimationFrame(() => rise(least));
        settle();
        if (!to && (onScreen || document.hasFocus())) letGo();
      }
    }

    /** So that the next tap on the field moves the focus, and from something that hears of it. */
    const letGo = () => box!.focus({ preventScroll: true });
    function onTouch() {
      const kept = onScreen && document.activeElement === field && covered() <= BAR;
      if (!zoomed() && (kept || !box!.contains(document.activeElement))) letGo();
    }

    /** Only now does the window have its full height, and the list its own to scroll in. */
    function onOpened(event: AnimationEvent) {
      if (event.target !== box || !opening) return;
      opening = false;
      rise(keys, true);
      cancelAnimationFrame(frame);
      const then = () => {
        // The foot has its transition back once React has heard too.
        if (box!.dataset.phase === "opening") frame = requestAnimationFrame(then);
        else if (document.activeElement === field) riseWithKeyboard();
        else onResize();
      };
      frame = requestAnimationFrame(then);
    }
    const take = () => void (taken = true);

    rise(least);
    viewport.addEventListener("resize", onResize);
    viewport.addEventListener("scroll", settle);
    box.addEventListener("animationend", onOpened);
    box.addEventListener("focus", onFocus, true);
    box.addEventListener("blur", onBlur, true);
    field.addEventListener("touchstart", onTouch, { passive: true });
    list.addEventListener("pointerdown", take);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(sinking);
      clearTimeout(settling);
      clearTimeout(waiting);
      viewport.removeEventListener("resize", onResize);
      viewport.removeEventListener("scroll", settle);
      box.removeEventListener("animationend", onOpened);
      box.removeEventListener("focus", onFocus, true);
      box.removeEventListener("blur", onBlur, true);
      field.removeEventListener("touchstart", onTouch);
      list.removeEventListener("pointerdown", take);
      box.style.removeProperty("--keys");
      box.style.removeProperty("--slid");
      room.style.height = "";
      field.style.caretColor = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs
  }, [active]);
}
