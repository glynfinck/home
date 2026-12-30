"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

/** Two lines of something longer, and a button for the rest when there is any. */
export function Clamped({ open: startsOpen = false, children }: { open?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(startsOpen);
  const [long, setLong] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);

  // Whether two lines cut it short depends on the width.
  React.useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const line = parseFloat(getComputedStyle(el).lineHeight);
      setLong(el.scrollHeight > 2.5 * line);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div>
      <div ref={box} className={cn(!open && "line-clamp-2")}>
        {children}
      </div>
      {long ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="mt-1 font-mono text-xs text-brand hover:underline max-md:py-1.5"
        >
          {open ? "show less" : "show it all"}
        </button>
      ) : null}
    </div>
  );
}
