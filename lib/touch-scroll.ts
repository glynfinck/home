import { useEffect } from "react";

/**
 * Lets an element scroll by touch inside a Radix modal (Dialog, Sheet) on iOS.
 *
 * A modal Radix dialog locks page scroll with react-remove-scroll. It listens
 * for every `touchmove` on the document and cancels the ones it thinks would
 * scroll something outside the dialog. It decides from the first move of a
 * swipe: if that move is even a pixel more sideways than vertical, or has no
 * vertical part, it finds nothing that scrolls that way and cancels it.
 *
 * iOS Safari sends `touchmove` from the first pixel a finger moves, and a
 * cancelled first move cancels the whole swipe. A real swipe usually starts
 * with a little sideways wobble, so on an iPhone a long list in a dialog
 * mostly won't scroll at all. Chrome waits until the finger has travelled
 * about 15px before sending `touchmove`, by which point the swipe is plainly
 * vertical, so the bug never shows in Chrome or its phone emulator.
 *
 * This keeps the element's own `touchmove` events from reaching
 * that document listener whenever the element has something to scroll. Give
 * the element `overscroll-contain` as well, so a swipe that reaches either end
 * of it bounces there instead of passing on to the page behind the dialog.
 * When nothing overflows, events pass through and the lock behaves as before.
 *
 * Takes the element itself rather than a ref object: dialog content mounts a
 * render after the dialog opens (its portal waits for the client), so keep the
 * element in state with a callback ref, e.g. `ref={setList}`, and the
 * listener attaches when it actually appears.
 */
export function useTouchScrollUnderLock(element: HTMLElement | null) {
  useEffect(() => {
    if (!element) return;
    const scroller = element;

    function onTouchMove(event: TouchEvent) {
      if (scroller.scrollHeight > scroller.clientHeight) {
        event.stopPropagation();
      }
    }

    // Passive: it never cancels anything, so the browser needn't wait for it.
    scroller.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => scroller.removeEventListener("touchmove", onTouchMove);
  }, [element]);
}
