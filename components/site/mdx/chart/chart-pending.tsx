import { Skeleton } from "@/components/ui/skeleton";
import { BREAKPOINTS } from "@/lib/charts/geometry";

/**
 * A figure's place in the article, held while it resolves.
 *
 * Sized from `BREAKPOINTS`, not from a guess: the narrow and wide plots differ
 * in height, and picking either one for both breakpoints means every
 * paragraph after the figure jumps when the real SVG arrives. The two heights
 * are swapped by the same `sm:` boundary `ChartFigure` uses to choose which
 * rendered width to show.
 *
 * Deliberately no title text. The chart record holds the title and this
 * component has not read it yet; inventing a placeholder word would be a
 * different kind of lie than an empty bar.
 */
export function ChartPending() {
  return (
    <figure
      className="my-10 border-t border-border pt-3 not-prose"
      aria-hidden="true"
    >
      <Skeleton className="h-3 w-12" />
      <Skeleton className="mt-2 h-5 w-64 max-w-full" />
      <Skeleton className="mt-2 h-4 w-full" />
      <div className="mt-4">
        <Skeleton
          className="w-full sm:hidden"
          style={{ height: BREAKPOINTS.narrow.height }}
        />
        <Skeleton
          className="hidden w-full sm:block"
          style={{ height: BREAKPOINTS.wide.height }}
        />
      </div>
      <Skeleton className="mt-3 h-3 w-48" />
    </figure>
  );
}
