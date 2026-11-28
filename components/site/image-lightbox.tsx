"use client";

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

import { cn } from "@/lib/utils";

type Item = { src: string; alt: string; caption?: string };

/**
 * Fullscreen image viewer, mounted once for the whole site.
 *
 * Any element with `data-lightbox` (and `data-lightbox-src`, `-alt`,
 * `-caption`) opens it: <Figure>, Markdown images and the project page's
 * banner. One delegated listener means those stay server components.
 *
 * Closes on Esc, the ✕ button, a swipe down, or a tap/click anywhere but
 * the controls. With more than one image on the page, a thumbnail strip,
 * side arrows (tablet and up), ← → keys and a sideways swipe move between
 * them.
 */
export function ImageLightbox() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [index, setIndex] = useState<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const close = useCallback(() => setIndex(null), []);
  const step = useCallback(
    (by: number) =>
      setIndex((i) =>
        i === null || items.length < 2
          ? i
          : (i + by + items.length) % items.length,
      ),
    [items.length],
  );

  // Open from any trigger on the page
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      const trigger = (event.target as Element | null)?.closest<HTMLElement>(
        "[data-lightbox]",
      );
      if (!trigger) return;
      event.preventDefault();
      const triggers = Array.from(
        document.querySelectorAll<HTMLElement>("[data-lightbox]"),
      );
      setItems(
        triggers.map((el) => ({
          src: el.dataset.lightboxSrc ?? "",
          alt: el.dataset.lightboxAlt ?? "",
          caption: el.dataset.lightboxCaption || undefined,
        })),
      );
      setIndex(Math.max(0, triggers.indexOf(trigger)));
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  const open = index !== null;

  // Show as a modal (top layer, focus kept inside, Esc fires `cancel`) and
  // hold the page still underneath
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Start on ✕, so Enter or Space closes straight away
      closeRef.current?.focus();
      const root = document.documentElement;
      const previous = root.style.overflow;
      root.style.overflow = "hidden";
      return () => {
        root.style.overflow = previous;
      };
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowRight") step(1);
    else if (event.key === "ArrowLeft") step(-1);
  }

  function onTouchStart(event: React.TouchEvent) {
    touch.current =
      event.touches.length === 1
        ? { x: event.touches[0].clientX, y: event.touches[0].clientY }
        : null;
  }

  function onTouchEnd(event: React.TouchEvent) {
    const start = touch.current;
    touch.current = null;
    // Leave pinch-zoomed panning alone
    if (!start || (window.visualViewport?.scale ?? 1) > 1.01) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      step(dx < 0 ? 1 : -1);
    } else if (dy > 90 && dy > Math.abs(dx) * 1.5) {
      close();
    }
  }

  const item = index !== null ? items[index] : undefined;
  const many = items.length > 1;

  return (
    <dialog
      ref={dialogRef}
      aria-label={item?.alt ? `Image: ${item.alt}` : "Image"}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      // Any tap that is not on a control closes, image included
      onClick={close}
      onKeyDown={onKeyDown}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      // A dark stage in both themes: photos and diagrams read best on it
      className={cn(
        "fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none overflow-hidden border-0 bg-black/95 p-0 text-white backdrop-blur-md backdrop:bg-transparent",
        "open:flex open:flex-col open:animate-in open:fade-in-0 open:duration-150 motion-reduce:animate-none",
      )}
    >
      {/* Top bar: position on the left, close on the right */}
      <div className="flex h-14 shrink-0 items-center justify-between px-3 sm:h-16 sm:px-4">
        <p
          aria-live="polite"
          className="pl-2 font-mono text-xs tracking-widest text-white/70"
        >
          {many && index !== null ? `${index + 1} / ${items.length}` : ""}
        </p>
        <button
          type="button"
          ref={closeRef}
          aria-label="Close"
          onClick={(event) => {
            event.stopPropagation();
            close();
          }}
          className={CONTROL}
        >
          <X className="size-5" />
        </button>
      </div>

      {item ? (
        <figure className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-3 pb-5 sm:px-20">
          <img
            key={item.src}
            src={item.src}
            alt={item.alt}
            className="min-h-0 max-w-full cursor-zoom-out object-contain select-none"
            draggable={false}
          />
          {item.caption ? (
            <figcaption className="max-w-2xl shrink-0 text-center text-sm text-balance text-white/75">
              {item.caption}
            </figcaption>
          ) : null}
        </figure>
      ) : null}

      {many && index !== null ? (
        <>
          {/* Side arrows from tablet width up; phones swipe or use the strip */}
          <button
            type="button"
            aria-label="Previous image"
            onClick={(event) => {
              event.stopPropagation();
              step(-1);
            }}
            className={cn(
              CONTROL,
              "absolute top-1/2 left-4 -translate-y-1/2 max-sm:hidden",
            )}
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Next image"
            onClick={(event) => {
              event.stopPropagation();
              step(1);
            }}
            className={cn(
              CONTROL,
              "absolute top-1/2 right-4 -translate-y-1/2 max-sm:hidden",
            )}
          >
            <ChevronRight className="size-5" />
          </button>

          {/* Thumbnail strip: jump to any image; scrolls sideways when long */}
          <div className="shrink-0 overflow-x-auto px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto flex w-max gap-2">
              {items.map((it, i) => (
                <button
                  key={`${it.src}-${i}`}
                  ref={(el) => {
                    // Keep the current one in view without scrolling the page
                    const row = el?.parentElement?.parentElement;
                    if (!el || !row || i !== index) return;
                    const a = el.getBoundingClientRect();
                    const b = row.getBoundingClientRect();
                    row.scrollLeft +=
                      a.left + a.width / 2 - (b.left + b.width / 2);
                  }}
                  type="button"
                  aria-label={`Show image ${i + 1}${it.alt ? `: ${it.alt}` : ""}`}
                  aria-current={i === index ? "true" : undefined}
                  onClick={(event) => {
                    event.stopPropagation();
                    setIndex(i);
                  }}
                  className={cn(
                    "h-11 w-16 shrink-0 overflow-hidden rounded-md transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:h-14 sm:w-20",
                    i === index
                      ? "opacity-100 ring-2 ring-white"
                      : "opacity-45 hover:opacity-80",
                  )}
                >
                  <img
                    src={it.src}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </dialog>
  );
}

const CONTROL =
  "grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-white transition-colors duration-150 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
