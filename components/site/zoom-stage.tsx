"use client";

/* eslint-disable @next/next/no-img-element */

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/utils";

export type ZoomHandle = {
  /** Zoom in or out by a factor around the middle of the stage. */
  zoomBy: (factor: number) => void;
  /** Fit ↔ zoomed in, around the middle of the stage. */
  toggle: () => void;
  reset: () => void;
};

type View = { s: number; x: number; y: number };
type Point = { x: number; y: number };

const FIT: View = { s: 1, x: 0, y: 0 };
const MAX_SCALE = 5;
/** Two taps closer than this (ms, px) are a double-tap. */
const DOUBLE_TAP_MS = 280;
const DOUBLE_TAP_PX = 40;
/** A pointer that travels further than this is a drag, not a tap. */
const TAP_SLOP_PX = 8;

/**
 * The image inside the fullscreen viewer, with its own zoom and pan, so the
 * browser never zooms the page behind it.
 *
 * - Pinch (touch), trackpad pinch (Chrome/Firefox send ctrl+wheel, Safari
 *   sends gesture events) and the mouse wheel zoom around the fingers or
 *   cursor.
 * - Double-tap or double-click toggles between fit and zoomed in.
 * - Drag pans while zoomed; the image can't be dragged off screen.
 * - At fit, a single tap calls `onTap` (the viewer closes) and a swipe calls
 *   `onSwipe` / `onDismiss`. While zoomed, neither fires, so moving around a
 *   zoomed image never closes it or changes image by accident.
 */
export function ZoomStage({
  src,
  alt,
  ref,
  onTap,
  onSwipe,
  onDismiss,
  onZoomedChange,
}: {
  src: string;
  alt: string;
  ref?: React.Ref<ZoomHandle>;
  onTap: () => void;
  onSwipe: (direction: 1 | -1) => void;
  onDismiss: () => void;
  onZoomedChange?: (zoomed: boolean) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [view, setViewState] = useState<View>(FIT);
  const [animate, setAnimate] = useState(false);
  const [dragging, setDragging] = useState(false);
  const viewRef = useRef<View>(FIT);

  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<
    | {
        kind: "one";
        start: Point;
        from: View;
        moved: boolean;
        /** Part of a pinch: never a tap or a swipe. */
        multi: boolean;
      }
    | { kind: "pinch"; dist: number; mid: Point; from: View }
    | null
  >(null);
  const lastTap = useRef<{ t: number; p: Point } | null>(null);
  const tapTimer = useRef<number | undefined>(undefined);
  const safariPinch = useRef<View | null>(null);

  /** Keep the image covering the stage: no panning past its edges. */
  const clamp = useCallback((v: View): View => {
    const box = boxRef.current;
    const img = imgRef.current;
    if (!box || !img) return v;
    const s = Math.min(MAX_SCALE, Math.max(1, v.s));
    const maxX = Math.max(0, (img.offsetWidth * s - box.clientWidth) / 2);
    const maxY = Math.max(0, (img.offsetHeight * s - box.clientHeight) / 2);
    return {
      s,
      x: Math.min(maxX, Math.max(-maxX, v.x)),
      y: Math.min(maxY, Math.max(-maxY, v.y)),
    };
  }, []);

  const setView = useCallback(
    (v: View, smooth: boolean) => {
      const next = clamp(v);
      viewRef.current = next;
      setAnimate(smooth);
      setViewState(next);
    },
    [clamp],
  );

  const centre = useCallback((): Point => {
    const r = boxRef.current?.getBoundingClientRect();
    return r
      ? { x: r.left + r.width / 2, y: r.top + r.height / 2 }
      : { x: 0, y: 0 };
  }, []);

  /** Scale to `s`, keeping the image point under `p` (screen) still. */
  const zoomTo = useCallback(
    (s: number, p: Point, smooth: boolean, from: View = viewRef.current) => {
      const c = centre();
      const target = Math.min(MAX_SCALE, Math.max(1, s));
      const qx = (p.x - c.x - from.x) / from.s;
      const qy = (p.y - c.y - from.y) / from.s;
      setView(
        { s: target, x: p.x - c.x - target * qx, y: p.y - c.y - target * qy },
        smooth,
      );
    },
    [centre, setView],
  );

  /** Double-tap target: the image's own pixels, at least 2.5x. */
  const zoomInScale = useCallback(() => {
    const img = imgRef.current;
    const natural =
      img && img.offsetWidth ? img.naturalWidth / img.offsetWidth : 0;
    return Math.min(MAX_SCALE, Math.max(2.5, natural));
  }, []);

  const toggleAt = useCallback(
    (p: Point) => {
      if (viewRef.current.s > 1.01) setView(FIT, true);
      else zoomTo(zoomInScale(), p, true);
    },
    [setView, zoomTo, zoomInScale],
  );

  useImperativeHandle(
    ref,
    () => ({
      zoomBy: (factor) => zoomTo(viewRef.current.s * factor, centre(), true),
      toggle: () => toggleAt(centre()),
      reset: () => setView(FIT, true),
    }),
    [zoomTo, centre, toggleAt, setView],
  );

  const zoomed = view.s > 1.01;
  useEffect(() => onZoomedChange?.(zoomed), [zoomed, onZoomedChange]);
  useEffect(() => () => window.clearTimeout(tapTimer.current), []);

  // Wheel and Safari's trackpad pinch need non-passive listeners to stop
  // the browser zooming the page instead
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    function onWheel(event: WheelEvent) {
      event.preventDefault();
      const lines = event.deltaMode === 1 ? 16 : 1;
      // ctrl+wheel is a trackpad pinch: smaller deltas, so a bigger gain
      const gain = event.ctrlKey ? 0.01 : 0.002;
      zoomTo(
        viewRef.current.s * Math.exp(-event.deltaY * lines * gain),
        { x: event.clientX, y: event.clientY },
        false,
      );
    }
    type GestureEvent = UIEvent & {
      scale: number;
      clientX: number;
      clientY: number;
    };
    function onGestureStart(event: Event) {
      event.preventDefault();
      // iOS sends these alongside touches, which the pointer handlers own
      safariPinch.current = pointers.current.size ? null : viewRef.current;
    }
    function onGestureChange(event: Event) {
      event.preventDefault();
      const from = safariPinch.current;
      if (!from) return;
      const e = event as GestureEvent;
      zoomTo(from.s * e.scale, { x: e.clientX, y: e.clientY }, false, from);
    }
    function onGestureEnd(event: Event) {
      event.preventDefault();
      safariPinch.current = null;
    }
    box.addEventListener("wheel", onWheel, { passive: false });
    box.addEventListener("gesturestart", onGestureStart);
    box.addEventListener("gesturechange", onGestureChange);
    box.addEventListener("gestureend", onGestureEnd);
    return () => {
      box.removeEventListener("wheel", onWheel);
      box.removeEventListener("gesturestart", onGestureStart);
      box.removeEventListener("gesturechange", onGestureChange);
      box.removeEventListener("gestureend", onGestureEnd);
    };
  }, [zoomTo]);

  function pinchFrom(): { dist: number; mid: Point } {
    const [a, b] = [...pointers.current.values()];
    return {
      dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  }

  function onPointerDown(event: React.PointerEvent) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    if (pointers.current.size === 1) {
      gesture.current = {
        kind: "one",
        start: { x: event.clientX, y: event.clientY },
        from: viewRef.current,
        moved: false,
        multi: false,
      };
    } else if (pointers.current.size === 2) {
      gesture.current = {
        kind: "pinch",
        ...pinchFrom(),
        from: viewRef.current,
      };
    }
  }

  function onPointerMove(event: React.PointerEvent) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    const g = gesture.current;
    if (!g) return;

    if (g.kind === "pinch" && pointers.current.size >= 2) {
      const { dist, mid } = pinchFrom();
      const c = centre();
      const s = Math.min(MAX_SCALE, Math.max(1, (g.from.s * dist) / g.dist));
      // The image point that started under the fingers stays under them
      const qx = (g.mid.x - c.x - g.from.x) / g.from.s;
      const qy = (g.mid.y - c.y - g.from.y) / g.from.s;
      setView({ s, x: mid.x - c.x - s * qx, y: mid.y - c.y - s * qy }, false);
      return;
    }

    if (g.kind === "one") {
      const dx = event.clientX - g.start.x;
      const dy = event.clientY - g.start.y;
      if (!g.moved && Math.hypot(dx, dy) > TAP_SLOP_PX) {
        g.moved = true;
        if (viewRef.current.s > 1.01) setDragging(true);
      }
      if (g.moved && viewRef.current.s > 1.01) {
        setView({ s: g.from.s, x: g.from.x + dx, y: g.from.y + dy }, false);
      }
    }
  }

  function onPointerUp(event: React.PointerEvent) {
    if (!pointers.current.delete(event.pointerId)) return;
    const g = gesture.current;

    // One finger lifted from a pinch: carry on as a pan from here
    if (g?.kind === "pinch" && pointers.current.size === 1) {
      const [p] = [...pointers.current.values()];
      gesture.current = {
        kind: "one",
        start: p,
        from: viewRef.current,
        moved: true,
        multi: true,
      };
      return;
    }
    if (pointers.current.size > 0) return;

    gesture.current = null;
    setDragging(false);
    if (event.type === "pointercancel" || !g || g.kind !== "one") return;

    const p = { x: event.clientX, y: event.clientY };
    if (!g.moved && !g.multi) {
      tap(p);
      return;
    }
    if (g.multi || g.from.s > 1.01) return;

    const dx = p.x - g.start.x;
    const dy = p.y - g.start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      onSwipe(dx < 0 ? 1 : -1);
    } else if (dy > 90 && dy > Math.abs(dx) * 1.5) {
      onDismiss();
    }
  }

  function tap(p: Point) {
    const now = performance.now();
    const last = lastTap.current;
    if (
      last &&
      now - last.t < DOUBLE_TAP_MS &&
      Math.hypot(p.x - last.p.x, p.y - last.p.y) < DOUBLE_TAP_PX
    ) {
      window.clearTimeout(tapTimer.current);
      lastTap.current = null;
      toggleAt(p);
      return;
    }
    lastTap.current = { t: now, p };
    window.clearTimeout(tapTimer.current);
    // Wait to see whether a second tap follows; a single tap at fit closes
    tapTimer.current = window.setTimeout(() => {
      lastTap.current = null;
      if (viewRef.current.s <= 1.01) onTap();
    }, DOUBLE_TAP_MS);
  }

  return (
    <div
      ref={boxRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      // Taps are handled above; don't let the click reach the dialog
      onClick={(event) => event.stopPropagation()}
      className={cn(
        "absolute inset-0 flex touch-none items-center justify-center overflow-hidden select-none",
        zoomed
          ? dragging
            ? "cursor-grabbing"
            : "cursor-grab"
          : "cursor-zoom-in",
      )}
    >
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        draggable={false}
        onDragStart={(event) => event.preventDefault()}
        className={cn(
          "max-h-full max-w-full",
          animate &&
            "transition-transform duration-200 ease-out motion-reduce:transition-none",
        )}
        style={{
          transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.s})`,
        }}
      />
    </div>
  );
}
