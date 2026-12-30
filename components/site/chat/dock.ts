"use client";

import * as React from "react";

/** The box's square hands over while it is still in sight, this far from the top of the screen: the navbar and a bit. */
const HANDS_OVER = 57 + 96;

/**
 * Passes the green square from the home page's box to the corner, and back.
 *
 * While the box can be seen its square is part of it and there is no button.
 * As the box leaves at the top its square breaks up into pixels, and the
 * button fills in from pixels in the corner. Nothing travels. Which of the two
 * has it is `data-has` on both; how it looks is in globals.css.
 */
export function useDock(
  box: HTMLElement | null,
  button: React.RefObject<HTMLButtonElement | null>,
  open: boolean,
) {
  const covered = React.useRef(open);
  React.useLayoutEffect(() => {
    covered.current = open;
  }, [open]);

  React.useLayoutEffect(() => {
    const corner = button.current;
    const key = box?.querySelector<HTMLElement>("[data-ask-key]");
    if (!box || !corner || !key) return;

    const looking = new IntersectionObserver(
      ([entry]) => {
        const docked = !entry.isIntersecting;
        if (corner.dataset.has === String(docked)) return;
        // Nothing to see change the first time, or behind the window.
        const still = corner.dataset.has === undefined || covered.current;
        for (const [el, has] of [
          [corner, docked],
          [key, !docked],
        ] as const) {
          el.dataset.has = String(has);
          el.toggleAttribute("data-still", still);
        }
      },
      { rootMargin: `-${HANDS_OVER}px 0px 0px 0px` },
    );
    looking.observe(box);
    return () => {
      looking.disconnect();
      delete corner.dataset.has;
      delete key.dataset.has;
    };
  }, [box, button]);
}
