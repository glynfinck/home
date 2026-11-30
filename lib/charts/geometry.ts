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
 * No left gutter: y-axis labels sit inside the plot, on top of their grid
 * lines, in the manner of the FT and Datawrapper, so the plot runs the full
 * width of the column and the units ride on the top label ("$2k net",
 * "1.0 spread") instead of a rotated axis title. `padding.top` holds that top
 * label; `padding.bottom` holds one row of x tick labels, and there are no
 * x-axis titles. A spec that labels line ends on the right widens
 * `padding.right` itself (see `pickPadding` in render.ts).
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
    padding: { left: 0, top: 16, right: 8, bottom: 24 },
  },
  wide: {
    width: 720,
    height: 314,
    padding: { left: 0, top: 16, right: 12, bottom: 24 },
  },
} as const;

export type Breakpoint = keyof typeof BREAKPOINTS;
