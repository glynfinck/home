import Link from "@/components/site/link";

import type { Ranked } from "@/lib/visit-stats";
import { cn } from "@/lib/utils";

/** The strip of numbers the Analytics pages open with: two by two on a phone, four across on a laptop. */
export function KpiStrip({ children }: { children: React.ReactNode }) {
  return (
    <section className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border/70 bg-border/70 lg:grid-cols-4">
      {children}
    </section>
  );
}

export function Kpi({
  label,
  value,
  note,
  live,
  href,
  i,
}: {
  label: string;
  value: number | string;
  note: string;
  live?: boolean;
  /** Where the number is taken apart. */
  href?: string;
  i: number;
}) {
  const content = (
    <>
      <span className="flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
        {live ? <span className="admin-pulse size-1.5 rounded-full bg-brand" /> : null}
        {label}
      </span>
      <span className="text-2xl font-semibold tracking-tight tabular-nums transition-colors duration-150 group-hover:text-brand sm:text-3xl">
        {typeof value === "number" ? value.toLocaleString("en-US") : value}
      </span>
      <span className="font-mono text-[11px] text-pretty text-muted-foreground">{note}</span>
    </>
  );
  const box = "admin-rise grid content-start gap-1 bg-card px-4 py-3.5";
  const style = { "--i": i } as React.CSSProperties;
  return href ? (
    <Link
      href={href}
      className={cn(box, "group outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset")}
      style={style}
    >
      {content}
    </Link>
  ) : (
    <div className={box} style={style}>
      {content}
    </div>
  );
}

/**
 * What came up most, with a bar behind each. With `href` a row narrows the
 * page to it, and pressing the one it is narrowed to lets go again.
 */
export function RankCard({
  title,
  unit = "visitors · views",
  rows,
  render = (key) => key,
  href,
  active,
  empty,
  action,
  narrow,
  className,
  i,
}: {
  title: string;
  unit?: string;
  rows: (Omit<Ranked, "views"> & { views?: number })[];
  render?: (key: string) => React.ReactNode;
  href?: (key: string | null) => string;
  active?: string | null;
  empty: string;
  action?: React.ReactNode;
  /** Shares its line with another on a phone, where only the first number fits. */
  narrow?: boolean;
  className?: string;
  i: number;
}) {
  const max = Math.max(1, ...rows.map((r) => r.visitors));
  return (
    <section
      className={cn("admin-rise min-w-0 overflow-hidden rounded-xl border border-border/70 bg-card", className)}
      style={{ "--i": i } as React.CSSProperties}
    >
      <header className="flex items-baseline justify-between gap-3 border-b border-border/70 px-4 py-2.5">
        <h2 className="truncate font-mono text-[11px] font-medium tracking-wider uppercase">{title}</h2>
        {action ?? <span className="shrink-0 font-mono text-[11px] text-muted-foreground max-lg:hidden">{unit}</span>}
      </header>
      {rows.length > 0 ? (
        <ul className="divide-y divide-border/50">
          {rows.map((row) => {
            const on = active === row.key;
            const line = (
              <>
                <span
                  aria-hidden
                  className={cn("absolute inset-y-1 left-0 rounded-r", on ? "bg-brand/25" : "bg-brand/10")}
                  style={{ width: `${(row.visitors / max) * 100}%` }}
                />
                <span className="relative flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate transition-colors duration-150 group-hover:text-brand">
                    {render(row.key)}
                  </span>
                  <span className="shrink-0 font-mono text-xs tabular-nums">
                    {row.visitors}
                    {row.views === undefined ? null : (
                      <span className={cn("text-muted-foreground", narrow && "max-md:hidden")}> · {row.views}</span>
                    )}
                  </span>
                </span>
              </>
            );
            return (
              <li key={row.key} className="text-sm">
                {href ? (
                  <Link
                    href={href(on ? null : row.key)}
                    aria-current={on || undefined}
                    scroll={false}
                    className="group relative block px-4 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset max-md:py-2.5"
                  >
                    {line}
                  </Link>
                ) : (
                  <div className="relative px-4 py-2 max-md:py-2.5">{line}</div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-4 py-6 text-sm text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}
