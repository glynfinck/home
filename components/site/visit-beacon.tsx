"use client";

import * as React from "react";

import { useSitePathname } from "@/lib/use-site-pathname";

/**
 * Counts a page view on every client-side navigation. Cookieless: the server
 * derives a once-a-day visitor id and stores no IP. Honours Do Not Track.
 * `ref` (from a /r/<code> share link) is read off the URL on arrival.
 */
export function VisitBeacon() {
  const pathname = useSitePathname();
  const first = React.useRef(true);

  React.useEffect(() => {
    if (navigator.doNotTrack === "1") return;
    const params = new URLSearchParams(window.location.search);
    const body = JSON.stringify({
      path: pathname,
      // The external referrer only matters for the page someone landed on.
      referrer: first.current ? document.referrer : "",
      ref: first.current ? params.get("ref") : null,
    });
    first.current = false;
    try {
      if (!navigator.sendBeacon?.("/api/visit", new Blob([body], { type: "text/plain" }))) {
        void fetch("/api/visit", { method: "POST", body, keepalive: true });
      }
    } catch {
      // Analytics is best effort.
    }
  }, [pathname]);

  return null;
}
