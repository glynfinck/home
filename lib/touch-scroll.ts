import { useCallback, useRef, type Ref } from "react";

/**
 * Lets lists inside a Radix modal (Dialog, Sheet, Select) scroll by touch on
 * iOS. Returns a ref for the modal's content element.
 *
 * A modal Radix overlay locks page scroll with react-remove-scroll. It listens
 * for every `touchmove` on the document and cancels the ones it thinks would
 * scroll something outside the overlay. It decides from the first move of a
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
 * When a touch moves over something inside the content that can scroll up or
 * down, this keeps the event from reaching that document listener, so the
 * browser scrolls it as usual. Everything else still goes to the lock, which
 * keeps the page behind from moving. Give the content `**:overscroll-contain`
 * too, so a swipe that reaches the end of a list stops there.
 *
 * Pass the caller's own ref, if any, to have it set as well.
 */
export function useTouchScrollUnderLock<T extends HTMLElement>(
  forwarded?: Ref<T>,
) {
  const detach = useRef<(() => void) | null>(null);

  return useCallback(
    (node: T | null) => {
      detach.current?.();
      detach.current = null;
      setRef(forwarded, node);
      if (!node) return;

      function onTouchMove(event: TouchEvent) {
        if (scrollerWithin(event.target, node!)) event.stopPropagation();
      }

      // Passive: it never cancels anything, so the browser needn't wait for it.
      node.addEventListener("touchmove", onTouchMove, { passive: true });
      detach.current = () => node.removeEventListener("touchmove", onTouchMove);
    },
    [forwarded],
  );
}

/** The nearest element from `target` up to `root` that can scroll vertically. */
function scrollerWithin(target: EventTarget | null, root: Element) {
  for (
    let element = target instanceof Element ? target : null;
    element;
    element = element.parentElement
  ) {
    if (element.scrollHeight > element.clientHeight) {
      const { overflowY } = getComputedStyle(element);
      if (overflowY === "auto" || overflowY === "scroll") return element;
    }
    if (element === root) break;
  }
  return null;
}

function setRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") ref(value);
  else if (ref) ref.current = value;
}
