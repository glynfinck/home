import type { VisitDay } from "@/lib/visit-stats";

/**
 * Daily visitors as bars, page views as a thin line over them. Plain SVG in
 * a fixed user space stretched to the card, like the sparklines.
 */
export function VisitsChart({ series }: { series: VisitDay[] }) {
  const W = 600;
  const H = 160;
  const max = Math.max(1, ...series.map((d) => Math.max(d.views, d.visitors)));
  const step = W / series.length;
  const y = (v: number) => H - (v / max) * (H - 12);
  const line = series
    .map((d, i) => `${i === 0 ? "M" : "L"}${(i + 0.5) * step},${y(d.views)}`)
    .join(" ");
  const first = series[0]?.date.slice(5);
  const last = series.at(-1)?.date.slice(5);

  return (
    <figure>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-40 w-full"
        role="img"
        aria-label={`Daily visitors over ${series.length} days, peaking at ${Math.max(0, ...series.map((d) => d.visitors))}`}
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1={0}
            x2={W}
            y1={H - f * (H - 12)}
            y2={H - f * (H - 12)}
            stroke="var(--border)"
            strokeDasharray="2 4"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {series.map((d, i) => (
          <rect
            key={d.date}
            x={i * step + step * 0.18}
            width={step * 0.64}
            y={y(d.visitors)}
            height={H - y(d.visitors)}
            rx={1.5}
            fill="var(--brand)"
            opacity={i === series.length - 1 ? 1 : 0.55}
            className="admin-grow"
            // The sweep takes as long for a year as for 30 days.
            style={{ "--i": (i / series.length) * 30 } as React.CSSProperties}
          >
            <title>{`${d.date}: ${d.visitors} visitors, ${d.views} views`}</title>
          </rect>
        ))}
        <path
          d={line}
          fill="none"
          stroke="var(--foreground)"
          strokeOpacity={0.45}
          strokeWidth={1.25}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <figcaption className="mt-2 flex items-center justify-between font-mono text-[11px] text-muted-foreground">
        <span>{first}</span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-sm bg-brand" /> visitors
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-px w-3 bg-foreground/50" /> views
          </span>
        </span>
        <span>{last}</span>
      </figcaption>
    </figure>
  );
}
