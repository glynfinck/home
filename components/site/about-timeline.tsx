"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export type AboutTimelineEntry = {
  when: string;
  /** Id of the `<When>` marker in the About text, if there is one. */
  anchor: string | null;
  content: React.ReactNode;
};

/**
 * The About timeline when the text carries `<When>` markers: oldest first,
 * like the story, sticky beside it on a laptop. The rail fills down to the
 * entry whose marker the reader last scrolled past, and each dated entry
 * jumps to its part of the text.
 */
export function AboutTimeline({ entries }: { entries: AboutTimelineEntry[] }) {
  const [active, setActive] = React.useState(-1);

  React.useEffect(() => {
    const markers = entries
      .map((entry, i) => ({
        i,
        el: entry.anchor ? document.getElementById(entry.anchor) : null,
      }))
      .filter((m): m is { i: number; el: HTMLElement } => m.el !== null);
    if (markers.length === 0) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      // A marker counts once it passes 40% down the screen; at the very end
      // of the page everything has been read.
      const line = window.innerHeight * 0.4;
      const atEnd =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 2;
      let next = -1;
      for (const m of markers) {
        if (m.el.getBoundingClientRect().top <= line) next = m.i;
      }
      setActive(atEnd ? entries.length - 1 : next);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [entries]);

  return (
    <ol className="relative space-y-3 pl-5">
      {/* The rail, then the part of it already read. */}
      <span
        aria-hidden
        className="absolute top-1 bottom-1 left-0 w-px bg-border"
      />
      <span
        aria-hidden
        className="absolute top-1 left-0 w-px bg-brand transition-[height] duration-300 ease-out motion-reduce:transition-none"
        style={{
          height:
            active < 0
              ? 0
              : `calc(${((active + 0.5) / entries.length) * 100}% - 0.25rem)`,
        }}
      />
      {entries.map((entry, i) => {
        const read = i <= active;
        const current = i === active;
        return (
          <li
            key={`${entry.when}-${i}`}
            className="relative text-sm"
            aria-current={current ? "step" : undefined}
          >
            <span
              aria-hidden
              className={cn(
                "absolute top-[0.45rem] -left-[calc(1.25rem+3.5px)] size-[7px] rounded-full transition-colors duration-300",
                current
                  ? "bg-brand ring-3 ring-brand/25"
                  : read
                    ? "bg-brand"
                    : "bg-muted-foreground/60",
              )}
            />
            {entry.anchor ? (
              <a
                href={`#${entry.anchor}`}
                className={cn(
                  "font-mono text-xs transition-colors hover:text-foreground",
                  current ? "text-brand" : "text-muted-foreground",
                )}
              >
                {entry.when}
              </a>
            ) : (
              <p className="font-mono text-xs text-muted-foreground">
                {entry.when}
              </p>
            )}
            <p
              className={cn(
                "mt-0.5 leading-relaxed transition-colors duration-300",
                current ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {entry.content}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
