/**
 * Phone-specific figure layouts, kept apart from the renderer.
 *
 * A figure is drawn twice on the server: a 720px copy for laptops and a 360px
 * copy for phones (see `BREAKPOINTS`). Both used to come from the same spec,
 * so a label that sat comfortably in the wide figure was squeezed into half
 * the width on a phone: in-plot annotations landed on the line and on each
 * other, and long category names ran into their neighbours.
 *
 * Two optional `usermeta` keys fix that per chart. Vega-Lite ignores
 * `usermeta`, so both are invisible to anything but this site:
 *
 * - `usermeta.narrow` is a patch applied only to the phone copy. It follows
 *   JSON Merge Patch (RFC 7386): objects merge key by key, `null` deletes a
 *   key, and any other value replaces what was there. One extension, because
 *   most of the site's figures are layered: an *object* whose keys are all
 *   indices, applied to an *array*, patches those elements in place, and a
 *   `null` element removes that element. So `{"layer": {"2": null}}` drops the
 *   third layer on phones and `{"layer": {"0": {"mark": {"dx": 4}}}}` nudges
 *   the first. An index past the end appends a new element. `padding` in the patch widens the phone figure's margins; the
 *   plot area shrinks to match.
 * - `usermeta.legend` is a key rendered in HTML under the plot, in the manner
 *   of shadcn's `ChartLegend`. It is how a phone figure can trade long in-plot
 *   labels for short tags (b*, d*) and still say what each tag means. With
 *   `on: "narrow"` (the default) it shows only on phones, where the in-plot
 *   labels it replaces have been patched out.
 *
 * No dependencies, so the client components can import the legend types
 * without pulling vega into their bundles.
 */

export type LegendMark = "line" | "dashed" | "dot" | "bar" | "rule";

export type LegendItem = {
  label: string;
  /** Short tag drawn in the plot, repeated here so the reader can match them. */
  symbol?: string;
  mark?: LegendMark;
  /** Any CSS colour; theme variables (`var(--series-2)`) follow the toggle. */
  color?: string;
};

export type ChartLegendConfig = {
  items: LegendItem[];
  /** Where the key shows. Defaults to phones only. */
  on?: "narrow" | "always";
};

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIndexPatch(value: Record<string, unknown>): boolean {
  const keys = Object.keys(value);
  return keys.length > 0 && keys.every((key) => /^\d+$/.test(key));
}

/** RFC 7386 merge patch, plus index patches on arrays (see the module note). */
export function mergePatch(target: unknown, patch: unknown): unknown {
  if (Array.isArray(target) && isObject(patch) && isIndexPatch(patch)) {
    const removed = new Set<number>();
    const next = target.map((element, index) => {
      if (!(String(index) in patch)) return element;
      const change = patch[String(index)];
      if (change === null) {
        removed.add(index);
        return element;
      }
      return mergePatch(element, change);
    });
    // Indices past the end append, in order: how a phone layout adds a layer.
    const appended = Object.keys(patch)
      .map(Number)
      .filter((index) => index >= target.length)
      .sort((a, b) => a - b)
      .map((index) => patch[String(index)])
      .filter((change) => change !== null)
      .map((change) => mergePatch(undefined, change));
    return [...next.filter((_, index) => !removed.has(index)), ...appended];
  }

  if (!isObject(patch)) return patch;

  const base: Record<string, unknown> = isObject(target) ? { ...target } : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete base[key];
    else base[key] = mergePatch(base[key], value);
  }
  return base;
}

function usermeta(spec: Record<string, unknown>): Record<string, unknown> {
  return isObject(spec.usermeta) ? spec.usermeta : {};
}

/**
 * The spec a breakpoint draws: the stored spec, with `usermeta.narrow` applied
 * on phones. The wide figure is always the spec exactly as stored.
 */
export function specForBreakpoint(
  spec: Record<string, unknown>,
  breakpoint: "narrow" | "wide",
): Record<string, unknown> {
  const patch = usermeta(spec).narrow;
  if (breakpoint !== "narrow" || !isObject(patch)) return spec;
  return mergePatch(spec, patch as Json) as Record<string, unknown>;
}

const MARKS = new Set<LegendMark>(["line", "dashed", "dot", "bar", "rule"]);

/** The legend a spec declares, or undefined. Malformed entries are dropped. */
export function chartLegend(
  spec: Record<string, unknown>,
): ChartLegendConfig | undefined {
  const legend = usermeta(spec).legend;
  if (!isObject(legend) || !Array.isArray(legend.items)) return undefined;

  const items: LegendItem[] = [];
  for (const raw of legend.items) {
    if (!isObject(raw) || typeof raw.label !== "string") continue;
    items.push({
      label: raw.label,
      symbol: typeof raw.symbol === "string" ? raw.symbol : undefined,
      mark: MARKS.has(raw.mark as LegendMark) ? (raw.mark as LegendMark) : undefined,
      color: typeof raw.color === "string" ? raw.color : undefined,
    });
  }
  if (items.length === 0) return undefined;

  return { items, on: legend.on === "always" ? "always" : "narrow" };
}

/**
 * The rows a compiled Vega spec can take, out of the rows shared by both
 * widths.
 *
 * Both copies of a figure are handed one set of rows (see `ChartFigure`), but
 * a phone layout that drops a layer can leave a dataset unused, and Vega-Lite
 * leaves unused datasets out of the compiled spec. `view.data()` with a name
 * the view does not define throws, which would leave the phone copy stuck on
 * its server-rendered fallback with no tooltips.
 */
export function rowsForSpec(
  spec: Record<string, unknown>,
  rows: Record<string, unknown[]>,
): Record<string, unknown[]> {
  const names = new Set(
    (Array.isArray(spec.data) ? spec.data : [])
      .map((source) => (isObject(source) ? source.name : undefined))
      .filter((name): name is string => typeof name === "string"),
  );
  return Object.fromEntries(
    Object.entries(rows).filter(([name]) => names.has(name)),
  );
}
