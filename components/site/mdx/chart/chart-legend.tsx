import type { ChartLegendConfig, LegendItem } from "@/lib/charts/responsive";
import { cn } from "@/lib/utils";

/**
 * The key under a figure, in HTML rather than inside the plot.
 *
 * The same idea as shadcn's `ChartLegend`: text in the page wraps, scales with
 * the reader's font size and never collides with a line, which in-plot labels
 * on a 360px figure cannot promise. A phone figure trades its long in-plot
 * labels for short tags (b*, d*) via `usermeta.narrow`, and this says what
 * each tag means. Declared with `usermeta.legend`; see lib/charts/responsive.ts.
 */
export function ChartLegend({ legend }: { legend: ChartLegendConfig }) {
  return (
    <ul
      className={cn(
        "flex flex-wrap gap-x-4 gap-y-1.5 px-4 pt-1 pb-3 text-xs text-muted-foreground",
        legend.on === "narrow" && "sm:hidden print:hidden",
      )}
    >
      {legend.items.map((item) => (
        <li key={`${item.symbol ?? ""}${item.label}`} className="flex items-center gap-1.5">
          <Swatch item={item} />
          {item.symbol ? (
            <span className="font-medium text-foreground">{item.symbol}</span>
          ) : null}
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

function Swatch({ item }: { item: LegendItem }) {
  const color = item.color ?? "var(--muted-foreground)";
  const common = "inline-block shrink-0";

  switch (item.mark ?? "line") {
    case "dashed":
      return (
        <span
          aria-hidden="true"
          className={cn(common, "w-4 border-t-2 border-dashed")}
          style={{ borderColor: color }}
        />
      );
    case "dot":
      return (
        <span
          aria-hidden="true"
          className={cn(common, "size-2 rounded-full")}
          style={{ backgroundColor: color }}
        />
      );
    case "bar":
      return (
        <span
          aria-hidden="true"
          className={cn(common, "size-2.5 rounded-[2px]")}
          style={{ backgroundColor: color }}
        />
      );
    case "rule":
      return (
        <span
          aria-hidden="true"
          className={cn(common, "h-3 w-px")}
          style={{ backgroundColor: color }}
        />
      );
    default:
      return (
        <span
          aria-hidden="true"
          className={cn(common, "h-0.5 w-4 rounded-full")}
          style={{ backgroundColor: color }}
        />
      );
  }
}
