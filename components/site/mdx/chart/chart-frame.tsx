import { cn } from "@/lib/utils";

/**
 * Shared shell for every figure, in the editorial manner of the FT and
 * Datawrapper: a rule across the top instead of a card, the running figure
 * number as an eyebrow, the title as a headline, and the caption as a dek
 * above the plot rather than a footnote below it. The reader learns what the
 * chart says before reading it, and nothing boxes the plot in on a phone.
 *
 * Under the plot sit the key (if any), the controls (if any), and one quiet
 * line with the source and a "Get the data" toggle.
 *
 * The table is not an afterthought. It is the accessible equivalent of the
 * plot for screen readers, the fallback when the SVG can't be perceived, and
 * the honest-sourcing gesture for a research post. Per the dataviz rules, a
 * tooltip may never be the only route to a value.
 */
export function ChartFrame({
  id,
  title,
  caption,
  source,
  controls,
  readout,
  legend,
  table,
  children,
  className,
}: {
  /** Anchor for links from the prose: `[Fig. 2](#fig-pairs-equity)`. */
  id?: string;
  title: string;
  caption?: string;
  source?: string;
  controls?: React.ReactNode;
  readout?: React.ReactNode;
  /**
   * Series key for multi-series figures (a `ChartLegend`). Always present when
   * there are two or more series: identity must never depend on colour alone.
   */
  legend?: React.ReactNode;
  table?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <figure
      id={id}
      // Counted by the `figure` counter in globals.css; tables and code
      // blocks are <figure>s too and do not carry this.
      data-figure
      className={cn(
        "my-10 border-t border-foreground pt-3 not-prose",
        className,
      )}
    >
      <figcaption>
        {/* `figure-label` puts the running figure number above the title
            (globals.css). */}
        <p className="figure-label text-[17px] leading-snug font-semibold tracking-tight text-balance text-foreground">
          {title}
        </p>
        {caption ? (
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {caption}
          </p>
        ) : null}
      </figcaption>

      {readout ? <div className="mt-1">{readout}</div> : null}

      {/* `touch-action: pan-y` hands a sideways finger drag to the chart's
          crosshair while a vertical one still scrolls the page. */}
      <div className="mt-4 touch-pan-y">{children}</div>

      {/* Brings its own spacing, so a phone-only key leaves nothing behind
          on wider screens. See ChartLegend. */}
      {legend}

      {controls ? <div className="mt-4 print:hidden">{controls}</div> : null}

      {source || table ? (
        <details className="group mt-3 border-t border-border/60 pt-2 text-xs text-muted-foreground">
          <summary
            className={cn(
              "flex list-none flex-wrap items-baseline justify-between gap-x-4 gap-y-1 [&::-webkit-details-marker]:hidden",
              table ? "cursor-pointer" : "pointer-events-none",
            )}
          >
            <span>{source ? `Source: ${source}` : null}</span>
            {table ? (
              <span className="font-mono tracking-widest text-brand uppercase print:hidden">
                <span className="group-open:hidden">Get the data</span>
                <span className="hidden group-open:inline">Hide the data</span>
              </span>
            ) : null}
          </summary>
          {table ? (
            <div className="mt-3 max-h-80 overflow-auto rounded-md border border-border/60 print:hidden">
              {table}
            </div>
          ) : null}
        </details>
      ) : null}
    </figure>
  );
}

/** Consistent table chrome for the `<details>` data view. */
export function DataTable({
  columns,
  rows,
}: {
  columns: string[];
  rows: (string | number)[][];
}) {
  return (
    <table className="w-full border-collapse text-left text-xs">
      <thead className="sticky top-0 bg-card">
        <tr>
          {columns.map((column, i) => (
            <th
              key={column}
              scope="col"
              className={cn(
                "border-b border-border/60 px-3 py-2 font-medium text-foreground",
                i > 0 && "text-right",
              )}
            >
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="font-mono">
        {rows.map((row, i) => (
          <tr key={i} className="border-b border-border/40 last:border-0">
            {row.map((cell, j) => (
              <td
                key={j}
                className={cn(
                  "px-3 py-1.5",
                  j > 0 && "text-right tabular-nums",
                )}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Placeholder shown when a figure's `src` can't be loaded. */
export function ChartError({ src }: { src: string }) {
  return (
    <div className="my-8 rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground not-prose">
      Figure data unavailable
      <span className="mt-1 block font-mono text-xs opacity-70">{src}</span>
    </div>
  );
}
