import Link from "next/link";

import { StatusBadge } from "@/components/admin/status-badge";
import { cn } from "@/lib/utils";

/**
 * The one list style every admin section shares: a card with a mono summary
 * line, then rows of status, serif title, mono meta and a right-hand column
 * for numbers. Rows are whole-row links. On a phone the right column drops
 * under the title and the status moves to the top-right corner.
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
      className={cn(
        "admin-rise overflow-hidden rounded-xl border border-border/70 bg-card",
        className,
      )}
      style={{ "--i": 3 } as React.CSSProperties}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-2.5 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
        <span>{summary}</span>
        {hint ? <span className="hidden normal-case tracking-normal sm:inline">{hint}</span> : null}
      </div>
      {hasRows ? (
        <div className="divide-y divide-border/70">{children}</div>
      ) : (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}

export function AdminListRow({
  href,
  status,
  title,
  meta,
  aside,
  lead,
}: {
  href: string;
  status?: string;
  title: React.ReactNode;
  /** Mono details under the title: slug, date, tags. Falsy items are dropped. */
  meta?: React.ReactNode[];
  /** Right-hand numbers on a laptop; a line under the meta on a phone. */
  aside?: React.ReactNode;
  /** A thumbnail before the title. */
  lead?: React.ReactNode;
}) {
  const shown = (meta ?? []).filter(Boolean);
  return (
    <Link
      href={href}
      className="group relative flex gap-3 px-4 py-3 transition-colors duration-150 hover:bg-accent/50 sm:items-center sm:gap-4"
    >
      {status ? (
        <span className="absolute top-3 right-4 sm:static sm:w-24 sm:shrink-0">
          <StatusBadge status={status} />
        </span>
      ) : null}
      {lead ? <span className="shrink-0">{lead}</span> : null}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block font-serif text-[17px] leading-snug font-semibold transition-colors duration-150 group-hover:text-brand sm:truncate",
            status && "pr-24 sm:pr-0",
          )}
        >
          {title}
        </span>
        {shown.length > 0 ? (
          <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11.5px] text-muted-foreground">
            {shown.map((item, i) => (
              <span key={i} className="max-w-full truncate">
                {item}
              </span>
            ))}
          </span>
        ) : null}
        {aside ? (
          <span className="mt-1.5 flex flex-wrap items-center gap-x-3 font-mono text-[11.5px] text-muted-foreground sm:hidden">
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
