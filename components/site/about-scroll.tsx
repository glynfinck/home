"use client";

import * as React from "react";

/**
 * Makes the About page follow the reader. The page is server-rendered with
 * data attributes; this finds them and writes styles straight to the DOM on
 * each animation frame (no React state per scroll event):
 *
 * - `[data-about-story]`: the text, with a `<Milestone>` (`[data-milestone]`)
 *   for each timeline entry where it belongs in the story, and on a phone a
 *   rail at its left edge (`[data-about-rail-fill]`, `[data-about-rail-tail]`).
 * - `[data-about-tl]`: the timeline beside the text on a laptop, one
 *   `[data-about-item]` per milestone in the same order; `data-anchor` names
 *   its tag and `data-next` marks one still to come.
 * - `[data-about-end]`: the ending. Once the reader reaches the bottom the
 *   line runs on (dashed) into what's next and a terminal line types out.
 *
 * A reading line sits 35% down the screen at the top of the page and slides
 * to 95% by the bottom, so the last parts of the story still reach it.
 * Milestones written next to each other (no text between) are spread through
 * the text that follows them, so the line keeps moving while you read.
 */
const MESSAGE = 'echo "to be continued"';

const textOf = (m: HTMLElement) =>
  m.querySelector("[data-milestone-text]")?.textContent?.trim() ?? "";

export function AboutScroll() {
  const barRef = React.useRef<HTMLDivElement>(null);
  const [era, setEra] = React.useState<{ at: string; title: string } | null>(
    null,
  );

  React.useEffect(() => {
    const story = document.querySelector<HTMLElement>("[data-about-story]");
    if (!story) return;
    const markers = Array.from(
      story.querySelectorAll<HTMLElement>("[data-milestone]"),
    );
    if (markers.length === 0) return;
    const railFill = story.querySelector<HTMLElement>("[data-about-rail-fill]");
    const railTail = story.querySelector<HTMLElement>("[data-about-rail-tail]");
    const railBase = story.querySelector<HTMLElement>("[data-about-rail]");
    const tl = document.querySelector<HTMLElement>("[data-about-tl]");
    const tlFill = tl?.querySelector<HTMLElement>("[data-about-tl-fill]");
    const tlDash = tl?.querySelector<HTMLElement>("[data-about-tl-dash]");
    const count = document.querySelector<HTMLElement>("[data-about-count]");
    const items = tl
      ? Array.from(tl.querySelectorAll<HTMLElement>("[data-about-item]"))
      : [];
    const past = items.filter((li) => !li.hasAttribute("data-next"));
    const end = document.querySelector<HTMLElement>("[data-about-end]");
    const endType = end?.querySelector<HTMLElement>("[data-about-end-type]");
    const endDot = end?.querySelector<HTMLElement>("[data-about-end-dot]");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    const docTop = (el: Element) =>
      el.getBoundingClientRect().top + window.scrollY;

    // Where each past entry sits in the text, in page coordinates. Tags
    // written together share a spot, so spread them to the next one.
    const pastMarkers = past.map(
      (li) =>
        markers.find((m) => m.id === li.dataset.anchor) ??
        markers[items.indexOf(li)],
    );
    const anchors = () => {
      const tops = pastMarkers.map((m) => (m ? docTop(m) : 0));
      const storyEnd = end ? docTop(end) : docTop(story) + story.offsetHeight;
      const out: number[] = [];
      let i = 0;
      while (i < tops.length) {
        let j = i;
        while (j + 1 < tops.length && Math.abs(tops[j + 1] - tops[i]) < 4) j++;
        const start = tops[i];
        const stop = j + 1 < tops.length ? tops[j + 1] : storyEnd;
        const size = j - i + 1;
        for (let k = 0; k < size; k++) out.push(start + ((stop - start) * k) / size);
        i = j + 1;
      }
      let prev = Number.NEGATIVE_INFINITY;
      return out.map((at) => (prev = Math.max(at, prev + 1)));
    };

    let done = false;
    let typer = 0;
    const setDone = (on: boolean) => {
      if (on === done) return;
      done = on;
      document.documentElement.toggleAttribute("data-about-done", on);
      if (!endType) return;
      window.clearInterval(typer);
      endType.textContent = "";
      if (!on) {
        if (railTail) railTail.style.height = "0px";
        return;
      }
      // The timeline's dashed run from the last entry into "next".
      const next = items.find((li) => li.hasAttribute("data-next"));
      const last = past[past.length - 1];
      if (tlDash && next && last) {
        tlDash.style.top = `${last.offsetTop + 15}px`;
        tlDash.style.setProperty(
          "--dash-h",
          `${next.offsetTop - last.offsetTop - 4}px`,
        );
      }
      // On a phone, the rail's dashed run down to the ending's dot.
      if (railTail && railFill && endDot) {
        const from = railFill.offsetHeight;
        const to =
          endDot.getBoundingClientRect().top - story.getBoundingClientRect().top;
        railTail.style.top = `${from}px`;
        requestAnimationFrame(() => {
          railTail.style.height = `${Math.max(0, to - from)}px`;
        });
      }
      if (reduced.matches) {
        endType.textContent = MESSAGE;
        return;
      }
      let typed = 0;
      typer = window.setInterval(() => {
        typed += 1;
        endType.textContent = MESSAGE.slice(0, typed);
        if (typed >= MESSAGE.length) window.clearInterval(typer);
      }, 45);
    };

    let frame = 0;
    let lastEra = -1;
    const update = () => {
      frame = 0;
      const vh = window.innerHeight;
      const max = Math.max(1, document.documentElement.scrollHeight - vh);
      const prog = Math.min(1, window.scrollY / max);
      const lineDoc = window.scrollY + vh * (0.35 + 0.6 * prog * prog);
      const line = lineDoc - window.scrollY;

      // The part of the story being read.
      let cur = 0;
      markers.forEach((m, i) => {
        if (m.getBoundingClientRect().top <= line) cur = i;
      });
      markers.forEach((m, i) => {
        m.dataset.state = i < cur ? "read" : i === cur ? "now" : "";
      });
      if (cur !== lastEra) {
        lastEra = cur;
        setEra({
          at: markers[cur].dataset.when ?? "",
          title: textOf(markers[cur]),
        });
      }

      // The timeline: a fractional position from dot to dot.
      if (tl && tlFill && past.length > 0) {
        const a = anchors();
        const n = a.length;
        let pos = 0;
        if (lineDoc >= a[n - 1]) pos = n - 1;
        else
          for (let i = 0; i < n - 1; i++) {
            if (lineDoc < a[i + 1]) {
              pos = i + Math.max(0, (lineDoc - a[i]) / (a[i + 1] - a[i]));
              break;
            }
          }
        const active = Math.floor(pos);
        items.forEach((li, i) => {
          li.dataset.state =
            li.hasAttribute("data-next") || i > active
              ? ""
              : i === active
                ? "now"
                : "read";
        });
        const dot = (j: number) => past[j].offsetTop + 12;
        const yA = dot(active);
        const yB = active + 1 < n ? dot(active + 1) : yA;
        tlFill.style.height = `${Math.max(0, yA + (yB - yA) * (pos - active) - 8)}px`;
        if (count) count.textContent = `${active + 1} / ${items.length}`;
      }

      // Phone: the rail in the text fills to the reading line, and stops at
      // the ending's dot.
      if (railFill) {
        const sr = story.getBoundingClientRect();
        const cap = endDot
          ? endDot.getBoundingClientRect().top - sr.top
          : sr.height;
        if (railBase) railBase.style.height = `${cap}px`;
        railFill.style.height = `${Math.max(0, Math.min(cap, line - sr.top))}px`;
      }

      // The bar under the navbar (phone) shows once the story has started.
      const bar = barRef.current;
      if (bar) {
        const sr = story.getBoundingClientRect();
        bar.dataset.show = sr.top < 80 && sr.bottom > 160 ? "true" : "";
      }

      if (window.scrollY >= max - 6) setDone(true);
      else if (window.scrollY < max - 260) setDone(false);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    // Clicking an entry lands with its own point in the text on the reading
    // line, so the entry clicked is the one that lights (a plain #anchor
    // jump would land at the start of its part of the story, which can
    // belong to an earlier entry).
    const onClick = (event: MouseEvent) => {
      const clicked = event.target as Element;
      const li = clicked.closest<HTMLElement>("[data-about-item]");
      const own = clicked.closest("a");
      // Links inside an entry's text go where they point.
      if (!li || (own && !own.hasAttribute("data-about-jump"))) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = li.querySelector<HTMLAnchorElement>("[data-about-jump]");
      if (!link) return;
      event.preventDefault();
      const vh = window.innerHeight;
      const max = document.documentElement.scrollHeight - vh;
      const behavior: ScrollBehavior = reduced.matches ? "auto" : "smooth";
      const i = past.indexOf(li);
      if (i < 0) {
        window.scrollTo({ top: max, behavior });
        return;
      }
      const a = anchors();
      const target = a[i] + (i + 1 < a.length ? Math.min(2, (a[i + 1] - a[i]) / 2) : 2);
      // The reading line moves with the scroll, so solve for the scroll.
      let lo = 0;
      let hi = max;
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2;
        const p = mid / max;
        if (mid + vh * (0.35 + 0.6 * p * p) < target) lo = mid;
        else hi = mid;
      }
      window.scrollTo({ top: Math.ceil(hi), behavior });
      history.replaceState(null, "", link.getAttribute("href"));
    };
    tl?.addEventListener("click", onClick);
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      tl?.removeEventListener("click", onClick);
      if (frame) cancelAnimationFrame(frame);
      window.clearInterval(typer);
      document.documentElement.removeAttribute("data-about-done");
    };
  }, []);

  return (
    <div
      ref={barRef}
      aria-hidden
      className="about-erabar fixed inset-x-0 top-14 z-40 flex items-baseline gap-2.5 border-b border-border/60 bg-background/85 px-6 py-2 text-sm backdrop-blur-md lg:hidden"
    >
      <span className="font-mono text-xs text-brand">{era?.at}</span>
      <span className="min-w-0 truncate text-foreground">{era?.title}</span>
    </div>
  );
}
