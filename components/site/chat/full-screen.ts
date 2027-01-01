"use client";

import * as React from "react";

export const STILL = "(prefers-reduced-motion: reduce)";

const PACE = { duration: 360, easing: "cubic-bezier(0.3, 0, 0.1, 1)" } as const;

type Place = { window: DOMRect; head: DOMRect; line: DOMRect; round: string };

const placed = (window: HTMLElement, line: HTMLElement): Place => ({
  window: window.getBoundingClientRect(),
  head: window.querySelector("header")!.getBoundingClientRect(),
  line: line.getBoundingClientRect(),
  round: getComputedStyle(window).borderRadius,
});

/**
 * The window's full screen, and the way there and back.
 *
 * Left to the browser, the text would wrap anew in every frame and the prompt
 * line would be squeezed by what comes beside it. So only the window's edge, its
 * buttons and the line move, straight from where they were to where they will
 * be. The text is laid out for the new size at once, and fades in there.
 * `data-sizing` is on the window meanwhile (globals.css).
 */
export function useFullScreen(
  parts: {
    window: React.RefObject<HTMLElement | null>;
    line: React.RefObject<HTMLElement | null>;
    foot: React.RefObject<HTMLElement | null>;
    list: React.RefObject<HTMLElement | null>;
  },
  /** Puts the list back where it was being read, after any change of its size. */
  hold: () => () => void,
) {
  const [big, setBig] = React.useState(false);
  const [sizing, setSizing] = React.useState(false);
  const before = React.useRef<(Place & { keep: () => void }) | null>(null);
  const moving = React.useRef<Animation[]>([]);

  /** To the end of it at once. */
  const settle = React.useCallback(() => {
    for (const animation of moving.current) animation.cancel();
    moving.current = [];
    delete parts.window.current?.dataset.sizing;
    setSizing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs
  }, []);

  const resize = React.useCallback(
    (to: boolean) => {
      const box = parts.window.current;
      const line = parts.line.current;
      if (!box || !line) return;
      before.current = { ...placed(box, line), keep: hold() };
      setSizing(!window.matchMedia(STILL).matches);
      setBig(to);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs
    [hold],
  );

  React.useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    const { window: box, line, foot, list } = {
      window: parts.window.current,
      line: parts.line.current,
      foot: parts.foot.current,
      list: parts.list.current,
    };
    if (!was || !box || !line || !foot || !list) return;
    // Pressed again on the way: from where it has got to.
    for (const animation of moving.current) animation.cancel();
    delete box.dataset.sizing;
    was.keep();
    if (window.matchMedia(STILL).matches) return;

    const column = list.querySelector<HTMLElement>(".chat-column")!;
    const now = placed(box, line);
    const text = column.getBoundingClientRect();
    const edge = box.clientLeft;
    const { clientWidth, clientHeight } = document.documentElement;
    const px = (value: number) => `${value}px`;
    const place = ({ window: r, round }: Place) => ({
      right: px(clientWidth - r.right),
      bottom: px(clientHeight - r.bottom),
      width: px(r.width),
      height: px(r.height),
      borderRadius: round,
    });
    const inside = ({ window: r, line: l }: Place) => ({
      paddingLeft: px(l.left - r.left - edge),
      paddingRight: px(r.right - l.right - edge),
    });
    const beside = ({ window: r, head }: Place) => ({ marginRight: px(r.right - head.right - edge) });
    box.style.setProperty("--c", px(text.width));
    box.style.setProperty("--m", px(text.left - now.window.left - edge));
    box.dataset.sizing = "";

    const main = box.animate([place(was), place(now)], PACE);
    const fades = [column, ...box.querySelectorAll("aside")].map((el) =>
      el.animate({ opacity: [0, 0, 1], offset: [0, 0.3, 0.85] }, { duration: PACE.duration, easing: "linear" }),
    );
    const all = [
      main,
      box.querySelector("header")!.animate([beside(was), beside(now)], PACE),
      foot.animate([inside(was), inside(now)], PACE),
      ...fades,
    ];
    moving.current = all;
    const follow = () => {
      if (moving.current !== all) return;
      was.keep();
      requestAnimationFrame(follow);
    };
    follow();
    main.onfinish = () => {
      settle();
      was.keep();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs
  }, [big, settle]);

  return { big, sizing, resize, settle };
}
