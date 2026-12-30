"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { useSitePathname } from "@/lib/use-site-pathname";

/**
 * Which page the reader is on the way to, from the tap on its link until it,
 * or its loading screen, is there.
 *
 * Next shows a route's `loading.tsx` at once only if it had fetched it before
 * the tap, and never for a change after the `?`. Without this a tap could sit
 * on the old page for as long as the server took, as if it had frozen.
 * `Link` and `router.push` say where they are going, and `PageOnTheWay` and
 * `WhileItChanges` show its skeleton.
 */
let to: string | null = null;
/** Where the reader was at the tap, and where they were still heading then. */
let passed: string[] = [];
const listeners = new Set<() => void>();

/** Next can lose its way when taps come quickly. After this long the browser goes there itself. */
const GIVE_UP = 10_000;
let givingUp: ReturnType<typeof setTimeout> | undefined;

function tell(next: string | null) {
  if (next === to) return;
  to = next;
  clearTimeout(givingUp);
  window.removeEventListener("popstate", turnBack);
  if (next) {
    givingUp = setTimeout(() => isHere(next) || window.location.assign(next), GIVE_UP);
    // Back, before it got there.
    window.addEventListener("popstate", turnBack);
  }
  for (const listener of listeners) listener();
}

/** An address without what is after the `#`. The one in the bar, if none is given. */
const page = (href = window.location.href) => {
  const url = new URL(href, window.location.href);
  return url.pathname + url.search;
};

/** Whether the bar has this address already. If so, the reader has arrived. */
function isHere(href: string): boolean {
  const here = page(href) === page();
  if (here) tell(null);
  return here;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/**
 * Call with the address as the reader leaves for it. The page they are on
 * already doesn't count. It answers whether to go: a second tap on the same
 * link shouldn't, because Next then sometimes never shows the page (16.2).
 */
export function setOff(href: string): boolean {
  const url = new URL(href, window.location.href);
  if (url.origin !== window.location.origin) return true;
  if (to && page(to) === page(href)) return false;
  passed = to ? [page(), page(to)] : [page()];
  tell(page(href) === page() ? null : page(href) + url.hash);
  return true;
}

const turnBack = () => tell(null);

/**
 * Call when the address has changed. It may be news of the page before: with
 * quick taps that comes after the next one.
 */
export function arrive() {
  if (to && !passed.includes(page())) tell(null);
}

/**
 * The address the reader is on the way to, or null. With `ms` only once they
 * have waited that long: what was fetched before the tap is there sooner, and
 * a skeleton before it would only flash.
 */
export function useOnTheWay(ms = 0): string | null {
  const now = useSyncExternalStore(
    subscribe,
    () => to,
    () => null,
  );
  const [waited, setWaited] = useState<string | null>(null);
  useEffect(() => {
    if (!now || !ms) return;
    const timer = setTimeout(() => setWaited(now), ms);
    return () => {
      clearTimeout(timer);
      setWaited(null);
    };
  }, [now, ms]);
  return ms && waited !== now ? null : now;
}

/**
 * React can miss that the next page is ready when something else changes while
 * it waits for it, as a skeleton does: in 1,850 rounds of quick taps 3 stayed
 * on the skeleton for seconds, and none in 3,750 with this. Any change makes it
 * look again, so this makes a small one now and then until the page is there.
 * Try without it after an upgrade of Next (16.2 brings a React 19.3 canary).
 */
export function useSecondLook() {
  const waiting = useOnTheWay(NOTICED);
  const [, look] = useState(0);
  useEffect(() => {
    if (!waiting) return;
    // The site's pages don't listen for what is after the `?`, so this does.
    const timer = setInterval(() => isHere(waiting) || look((n) => n + 1), 300);
    return () => clearInterval(timer);
  }, [waiting]);
}

/**
 * The page to name while the reader is on the way: the one whose skeleton
 * shows, or the one that is there. For the address in the bar and the links
 * that mark where you are.
 */
export function useShownPathname(): string {
  const here = useSitePathname();
  return useOnTheWay(NOTICED)?.split(/[?#]/)[0] ?? here;
}

/** Under this a wait isn't noticed (Nielsen's tenth of a second), and nothing is shown for it. */
export const NOTICED = 100;
