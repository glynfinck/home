import type { Highlight } from "@/lib/highlights";
import { cn } from "@/lib/utils";

/**
 * Columns for one to four numbers, so they always fill the strip and no cell
 * is left empty. In a narrow strip three become a pair with the last across.
 */
const COLUMNS = [
  "grid-cols-1",
  "grid-cols-2",
  "grid-cols-2 @sm:grid-cols-3",
  "grid-cols-2 @sm:grid-cols-4",
];

/**
 * The headline numbers of a paper or an experience record, set in mono. The
 * figure that went against the hypothesis is amber: the honest number is the
 * one that should stand out.
 *
 * `-` in a value is typeset as a true minus so it aligns with the digits.
 */
export function Highlights({
  items,
  size = "card",
  className,
}: {
  items: Highlight[];
  /** `card` is the compact strip on a research card; `page` opens a paper. */
  size?: "card" | "page";
  className?: string;
}) {
  if (items.length === 0) return null;

  // Columns follow the strip's own width, not the screen's: a research card
  // on a tablet is phone-narrow, and four cells there squeeze the labels to
  // four lines and break "14.3 bps" in two.
  return (
    <div className={cn("@container", className)}>
      <dl
        className={cn(
          "grid gap-px overflow-hidden rounded-md border border-border/60 bg-border/60",
          COLUMNS[Math.min(items.length, COLUMNS.length) - 1],
        )}
      >
        {items.map((item) => (
          <div
            key={item.label}
            className={cn(
              "flex flex-col justify-between gap-1 bg-background",
              size === "page" ? "px-4 py-3" : "px-3 py-2.5",
              items.length === 3 && "last:col-span-2 @sm:last:col-span-1",
            )}
          >
            <dt className="font-mono text-[10px] leading-tight tracking-wider text-muted-foreground uppercase">
              {item.label}
            </dt>
            <dd
              className={cn(
                "font-mono tabular-nums",
                size === "page" ? "text-xl" : "text-base",
                item.tone === "negative" ? "text-series-2" : "text-foreground",
              )}
            >
              {item.value.replace(/^-/, "−")}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
