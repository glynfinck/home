/**
 * Figure geometry, kept apart from the renderer.
 *
 * `lib/charts/render.ts` is `server-only` and pulls in vega — several megabytes
 * that must never be reachable from a component tree. The loading fallbacks
 * need nothing from it but these numbers, and a placeholder that guesses the
 * height instead of importing it is how a figure ends up shifting the page when
 * it arrives. So the constants live here, with no dependencies, and the
 * renderer re-exports them.
 */

/**
 * Two rendered widths, chosen by CSS. See `ChartFigure`.
 *
 * `padding.bottom` has to hold a row of tick labels *and* an x-axis title:
 * 6px label padding, an 11px label, a gap, an 11px title and a 2px margin.
 * At 32/34 the title's top edge landed on the labels' bottom edge, so the two
 * rows touched and, on the narrow figure, overlapped.
 *
 * The narrow figure is proportionally taller (6:5 against the wide one's
 * roughly 7:3). A phone column is half as wide but a reader scrolls past it
 * just as easily, and the extra height is what keeps a busy line from
 * flattening into a band its labels have to sit on top of.
 */
export const BREAKPOINTS = {
  narrow: {
    width: 360,
    height: 300,
    padding: { left: 44, top: 12, right: 10, bottom: 40 },
  },
  wide: {
    width: 720,
    height: 314,
    padding: { left: 56, top: 16, right: 16, bottom: 40 },
  },
} as const;

export type Breakpoint = keyof typeof BREAKPOINTS;
