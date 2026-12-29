import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Highlights } from "@/components/site/highlights";
import { MAX_HIGHLIGHTS } from "@/lib/highlights";

/** Cells left empty in the strip's last row, narrow and wide. */
function gaps(count: number) {
  const items = Array.from({ length: count }, (_, i) => ({
    label: `n${i}`,
    value: `${i}`,
    tone: "neutral" as const,
  }));
  const html = renderToStaticMarkup(createElement(Highlights, { items }));
  const classes = html.match(/<dl class="([^"]*)"/)![1].split(" ");
  const cell = html.match(/<dl[^>]*><div class="([^"]*)"/)![1].split(" ");
  const read = (from: string[], prefix: string, fallback: number) => {
    const found = from.find((c) => c.startsWith(prefix));
    return found ? Number(found.slice(prefix.length)) : fallback;
  };
  const narrow = read(classes, "grid-cols-", 1);
  const wide = read(classes, "@sm:grid-cols-", narrow);
  const last = read(cell, "last:col-span-", 1);
  const lastWide = read(cell, "@sm:last:col-span-", last);
  const empty = (columns: number, span: number) =>
    (columns - ((count - 1 + span) % columns)) % columns;
  return { narrow: empty(narrow, last), wide: empty(wide, lastWide), columns: wide };
}

describe("the headline numbers strip", () => {
  it.each(Array.from({ length: MAX_HIGHLIGHTS }, (_, i) => i + 1))(
    "fills its width with %i of them",
    (count) => {
      expect(gaps(count)).toEqual({ narrow: 0, wide: 0, columns: count });
    },
  );
});
