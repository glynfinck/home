"use client";

import { useEffect } from "react";

/** The bar at the top covers this much. */
const BAR = 57;

/** The row the address names, `/experience#jonz`, or null. */
function named(): HTMLDetailsElement | null {
  let slug = window.location.hash.slice(1);
  try {
    slug = decodeURIComponent(slug);
  } catch {
    // A malformed escape names nothing.
  }
  const row = slug ? document.getElementById(slug) : null;
  return row instanceof HTMLDetailsElement ? row : null;
}

/**
 * Opens the row an address names, on arrival and on every hash link after
 * that. The browser scrolls to a closed row on its own but leaves it closed.
 *
 * It also keeps a row in view when opening it closes a long one above: the
 * page gets shorter there, and Safari doesn't make up for it.
 */
export function OpenFromAddress() {
  useEffect(() => {
    const show = () => {
      const row = named();
      if (!row) return;
      row.open = true;
      row.scrollIntoView({ block: "start" });
    };
    // A link to the address already in the bar changes nothing, so no event.
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href^='#']") : null;
      if (link && link.getAttribute("href") === window.location.hash) show();
    };
    const onToggle = ({ target }: Event) => {
      if (!(target instanceof HTMLDetailsElement) || target.name !== "record" || !target.open) return;
      if (target.getBoundingClientRect().top < BAR) target.scrollIntoView({ block: "start" });
    };
    show();
    window.addEventListener("hashchange", show);
    document.addEventListener("click", onClick);
    // `toggle` doesn't bubble.
    document.addEventListener("toggle", onToggle, true);
    return () => {
      window.removeEventListener("hashchange", show);
      document.removeEventListener("click", onClick);
      document.removeEventListener("toggle", onToggle, true);
    };
  }, []);

  return null;
}
