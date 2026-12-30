import { useCallback, useEffect, useRef, type Ref, type RefObject } from "react";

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

/**
 * Keeps a finger from moving anything but the lists inside `panel`, while
 * `active`. For a panel that covers the screen without a Radix lock.
 *
 * `overflow: hidden` holds the page still, but with the keyboard up iOS can
 * also slide the visible part of the page about, and everything fixed goes
 * with it. It does so for any drag that has nothing left to scroll. So a drag
 * that isn't over a list is cancelled, and a list at either end is moved one
 * pixel off it as the finger lands, which leaves it something to scroll.
 *
 * Two fingers, and any drag once zoomed in, are left alone.
 */
export function useTouchesStayInside(panel: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    if (!active) return;

    function onTouchStart(event: TouchEvent) {
      const list = panel.current && scrollerWithin(event.target, panel.current);
      if (!list) return;
      const end = list.scrollHeight - list.clientHeight;
      if (list.scrollTop <= 0) list.scrollTop = 1;
      else if (list.scrollTop >= end) list.scrollTop = end - 1;
    }
    function onTouchMove(event: TouchEvent) {
      if (event.touches?.length > 1 || (window.visualViewport?.scale ?? 1) > 1.01) return;
      const inside = panel.current;
      if (inside && (scrollerWithin(event.target, inside) || scrollerWithin(event.target, inside, true))) return;
      if (event.cancelable) event.preventDefault();
    }

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
    };
  }, [panel, active]);
}

/** The nearest element from `target` up to `root` that can scroll up and down, or sideways. */
function scrollerWithin(target: EventTarget | null, root: Element, sideways = false) {
  if (!(target instanceof Node) || !root.contains(target)) return null;
  for (
    let element = target instanceof Element ? target : null;
    element;
    element = element.parentElement
  ) {
    if (sideways ? element.scrollWidth > element.clientWidth : element.scrollHeight > element.clientHeight) {
      const { overflowX, overflowY } = getComputedStyle(element);
      if (["auto", "scroll"].includes(sideways ? overflowX : overflowY)) return element;
    }
    if (element === root) break;
  }
  return null;
}

function setRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") ref(value);
  else if (ref) ref.current = value;
}
