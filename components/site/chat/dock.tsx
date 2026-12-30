"use client";

import * as React from "react";

/** How long the square takes from one end of its line to the other. */
const SLIDE = 520;
/** How much of that its back edge leaves after its front edge. */
const BEHIND = 0.1;
/** The navbar's height: under it is out of sight. */
const NAVBAR = 57;

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const part = (t: number) => ease(Math.min(1, Math.max(0, t)));

/**
 * The green square, on its way between the home page's box and the corner.
 *
 * While the box can be seen its square is part of it and there is no button.
 * Scrolled away, the square comes out along the bottom of the screen, straight
 * under its place in the box, and slides right to the corner, where it is the
 * button. When the box comes back it slides off the same way. It grows out of
 * nothing, front edge first, so it is never just suddenly there.
 */
export function Dock({
  box,
  button,
  open,
}: {
  box: HTMLElement;
  button: React.RefObject<HTMLButtonElement | null>;
  open: boolean;
}) {
  const square = React.useRef<HTMLElement>(null);
  const covered = React.useRef(open);
  React.useLayoutEffect(() => {
    covered.current = open;
  }, [open]);

  React.useLayoutEffect(() => {
    const corner = button.current;
    const key = box.querySelector<HTMLElement>("[data-ask-key]");
    const sliding = square.current;
    if (!corner || !key || !sliding) return;

    /** 0 in the box, 1 in the corner. Not known until the box has been looked for. */
    let at: number | undefined;
    let to = 0;
    let frame = 0;
    let then = 0;

    function land(slid: boolean) {
      sliding!.hidden = true;
      key!.style.visibility = at === 1 ? "hidden" : "";
      if (at === 1) corner!.dataset.docked = slid ? "slid" : "";
      else delete corner!.dataset.docked;
    }

    function slide(now: number) {
      const by = Math.max(0, now - then) / SLIDE;
      then = now;
      at = to === 1 ? Math.min(1, at! + by) : Math.max(0, at! - by);
      if (at === to) return land(true);
      // Both ends can move meanwhile: the page is being scrolled.
      const start = key!.getBoundingClientRect().left;
      const end = corner!.getBoundingClientRect();
      const front = start + (end.left + end.height - start) * part(at / (1 - BEHIND));
      const back = start + (end.left - start) * part((at - BEHIND) / (1 - BEHIND));
      Object.assign(sliding!.style, {
        left: `${back}px`,
        top: `${end.top}px`,
        width: `${Math.max(0, front - back)}px`,
        height: `${end.height}px`,
      });
      frame = requestAnimationFrame(slide);
    }

    const looking = new IntersectionObserver(
      ([entry]) => {
        const next = entry.isIntersecting ? 0 : 1;
        if (next === to && at !== undefined) return;
        to = next;
        cancelAnimationFrame(frame);
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (at === undefined || still || covered.current) {
          at = to;
          land(false);
          return;
        }
        delete corner.dataset.docked;
        key.style.visibility = "hidden";
        sliding.hidden = false;
        then = performance.now();
        slide(then);
      },
      { rootMargin: `-${NAVBAR}px 0px 0px 0px` },
    );
    looking.observe(box);
    return () => {
      looking.disconnect();
      cancelAnimationFrame(frame);
      sliding.hidden = true;
      key.style.visibility = "";
      delete corner.dataset.docked;
    };
  }, [box, button]);

  return (
    <b ref={square} aria-hidden hidden className="chat-key pointer-events-none fixed z-40 justify-end overflow-hidden print:hidden">
      <span className="w-12 text-center max-md:w-14">&gt;</span>
    </b>
  );
}
