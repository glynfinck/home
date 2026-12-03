import { useLayoutEffect } from "react";

/**
 * Mirrors the visual viewport onto two CSS variables on `<html>` while
 * `active`:
 *
 * - `--vv-height`: the height of the part of the page the visitor can see.
 * - `--vv-top`: how far that part sits below the top of the layout viewport.
 *
 * iOS Safari doesn't shrink the layout viewport, `vh` or `dvh` when the
 * keyboard opens. Only the visual viewport shrinks, and Safari may also pan it
 * down to show the focused field. A fixed dialog sized and placed with
 * viewport units therefore ends up partly under the keyboard. Sizing it with
 * these variables keeps it inside what's actually visible.
 *
 * Read them with fallbacks, `var(--vv-height, 100dvh)` and
 * `var(--vv-top, 0px)`, for the first paint and for browsers without
 * `visualViewport`. The values are left in place on close so a closing
 * animation doesn't jump; the next open writes fresh ones before paint.
 */
export function useVisualViewportVars(active: boolean) {
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;

    const root = document.documentElement;
    function update() {
      root.style.setProperty("--vv-height", `${viewport!.height}px`);
      root.style.setProperty("--vv-top", `${viewport!.offsetTop}px`);
    }

    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, [active]);
}
