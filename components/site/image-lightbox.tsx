"use client";

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";

import { ZoomStage, type ZoomHandle } from "@/components/site/zoom-stage";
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
 * them. Zoom (pinch, double-tap, wheel, the zoom button, + − 0 keys) lives
 * in `zoom-stage.tsx`; while zoomed, taps and swipes move the image instead
 * of closing the viewer or changing image.
 */
export function ImageLightbox() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [index, setIndex] = useState<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const zoomRef = useRef<ZoomHandle>(null);
  const [zoomed, setZoomed] = useState(false);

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
    else if (event.key === "+" || event.key === "=")
      zoomRef.current?.zoomBy(1.5);
    else if (event.key === "-") zoomRef.current?.zoomBy(1 / 1.5);
    else if (event.key === "0") zoomRef.current?.reset();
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
      // A dark stage in both themes: photos and diagrams read best on it
      className={cn(
        "fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none touch-none overflow-hidden border-0 bg-black/95 p-0 text-white backdrop-blur-md backdrop:bg-transparent",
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
        <div className="flex gap-2">
          <button
            type="button"
            aria-label={zoomed ? "Zoom out" : "Zoom in"}
            aria-pressed={zoomed}
            onClick={(event) => {
              event.stopPropagation();
              zoomRef.current?.toggle();
            }}
            className={CONTROL}
          >
            {zoomed ? (
              <ZoomOut className="size-5" />
            ) : (
              <ZoomIn className="size-5" />
            )}
          </button>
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
      </div>

      {item ? (
        <figure className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-3 pb-5 sm:px-20">
          <div className="relative min-h-0 w-full flex-1">
            <ZoomStage
              // A new image starts at fit
              key={`${index}-${item.src}`}
              ref={zoomRef}
              src={item.src}
              alt={item.alt}
              onTap={close}
              onSwipe={step}
              onDismiss={close}
              onZoomedChange={setZoomed}
            />
          </div>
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

          {/* Thumbnail strip: jump to any image; scrolls sideways when long.
              A sideways scroller also clips up and down, so the top padding
              leaves room for the current thumbnail's ring and focus outline. */}
          <div className="shrink-0 touch-pan-x overflow-x-auto px-3 pt-1.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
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
                      ? "opacity-100 ring-2 ring-white ring-offset-2 ring-offset-black"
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
