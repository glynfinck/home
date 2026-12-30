import Link from "@/components/site/link";

import { StatusBadge } from "@/components/admin/status-badge";
import { cn } from "@/lib/utils";

/**
 * The one list style every admin section shares, drawn the way the site's own
 * lists are (the blog's post log): a mono line in the brand colour over a
 * rule, then rows divided by hairlines on the page itself, no card. Each row
 * has the status in a fixed gutter (where the blog keeps its dates), the
 * title in the site's sans, mono meta under it and a right-hand column for
 * numbers. Rows are whole-row links and, as on the site, hovering one turns
 * its title the brand colour. On a phone the right column drops under the
 * title and the status moves to the top-right corner.
 */
export function AdminList({
  summary,
  hint,
  children,
  empty,
  className,
}: {
  summary: React.ReactNode;
  hint?: React.ReactNode;
  children: React.ReactNode;
  empty?: React.ReactNode;
  className?: string;
}) {
  const hasRows = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <section
      className={cn("admin-rise", className)}
      style={{ "--i": 3 } as React.CSSProperties}
    >
      <div className="flex items-baseline justify-between gap-3 border-b border-border/60 pb-2 font-mono text-xs">
        <span className="tracking-widest text-brand uppercase">{summary}</span>
        {hint ? <span className="hidden text-muted-foreground sm:inline">{hint}</span> : null}
      </div>
      {hasRows ? (
        <div className="divide-y divide-border/60">{children}</div>
      ) : (
        <p className="py-10 text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}

export function AdminListRow({
  href,
  status,
  title,
  meta,
  warnings,
  aside,
  lead,
  rail,
}: {
  href: string;
  status?: string;
  title: React.ReactNode;
  /** Mono details under the title: slug, date, tags. Falsy items are dropped. */
  meta?: React.ReactNode[];
  /** What needs putting right, each on a line of its own under the meta. */
  warnings?: React.ReactNode[];
  /** Right-hand numbers on a laptop; a line under the meta on a phone. */
  aside?: React.ReactNode;
  /** A thumbnail before the title. */
  lead?: React.ReactNode;
  /**
   * Something drawn down the whole list beside the titles, such as a graph's
   * lines: it gets the row's full height, hairline included. Its middle is
   * the title's line on a phone and the row's own from `sm`.
   */
  rail?: React.ReactNode;
}) {
  const shown = (meta ?? []).filter(Boolean);
  return (
    <Link
      href={href}
      className="group relative flex gap-3 py-4 outline-none focus-visible:ring-2 focus-visible:ring-ring sm:items-center sm:gap-4"
    >
      {status ? (
        <span className="absolute top-4 right-0 flex sm:static sm:w-24 sm:shrink-0">
          <StatusBadge status={status} />
        </span>
      ) : null}
      {lead ? <span className="shrink-0">{lead}</span> : null}
      {rail ? (
        <span
          aria-hidden
          className="relative -mt-4 -mb-[17px] shrink-0 self-stretch [--middle:27px] sm:[--middle:calc(50%-0.5px)]"
        >
          {rail}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block leading-snug font-medium tracking-tight transition-colors duration-150 group-hover:text-brand sm:truncate",
            status && "pr-24 sm:pr-0",
          )}
        >
          {title}
        </span>
        {shown.length > 0 ? (
          <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-xs text-muted-foreground">
            {shown.map((item, i) => (
              <span key={i} className="max-w-full truncate">
                {item}
              </span>
            ))}
          </span>
        ) : null}
        {warnings?.filter(Boolean).map((warning, i) => (
          <span key={i} className="mt-0.5 block font-mono text-xs text-amber-700 dark:text-amber-300">
            {warning}
          </span>
        ))}
        {aside ? (
          <span className="mt-1.5 flex flex-wrap items-center gap-x-3 font-mono text-xs text-muted-foreground sm:hidden">
            {aside}
          </span>
        ) : null}
      </span>
      {aside ? (
        <span className="hidden shrink-0 items-center gap-4 font-mono text-xs text-muted-foreground tabular-nums sm:flex">
          {aside}
        </span>
      ) : null}
    </Link>
  );
}
