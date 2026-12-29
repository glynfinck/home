import { isExternal, type ExperienceRow } from "@/lib/experience";
import { cn } from "@/lib/utils";

/**
 * A checkbox as a terminal prints one: `[x]` when there is something a
 * visitor can open and check, `[ ]` when it is Glyn's own account.
 */
export function Tick({ on, className }: { on: boolean; className?: string }) {
  return (
    <span
      role="img"
      aria-label={on ? "You can check this" : "Own account"}
      className={cn(
        "font-mono text-xs whitespace-pre",
        on ? "text-brand" : "text-muted-foreground",
        className,
      )}
    >
      {on ? "[x]" : "[ ]"}
    </span>
  );
}

/** Before-and-after pairs, drawn as a diff: red for how it was, green for how it is now. */
export function Diff({
  changes,
  className,
}: {
  changes: { before: string; after: string }[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "max-w-xl overflow-hidden rounded-md border border-border/60 font-mono text-xs leading-relaxed",
        className,
      )}
    >
      {changes.map((change, i) => (
        <div key={i}>
          <p className="flex gap-3 bg-red-500/10 px-3 py-1.5 text-red-700 dark:text-red-300">
            <span aria-hidden>-</span>
            <span>
              <span className="sr-only">Before: </span>
              {change.before}
            </span>
          </p>
          <p className="flex gap-3 bg-brand/10 px-3 py-1.5 text-brand">
            <span aria-hidden>+</span>
            <span>
              <span className="sr-only">After: </span>
              {change.after}
            </span>
          </p>
        </div>
      ))}
    </div>
  );
}

const LINK = "underline decoration-border underline-offset-4 hover:text-brand";

/** The record's level of proof, the links behind it, and the pages that say more. */
export function Proof({ row, newTab = false }: { row: Pick<ExperienceRow, "links" | "pages">; newTab?: boolean }) {
  const checkable = row.links.length > 0;
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className={cn("flex items-center gap-2", !checkable && "text-muted-foreground")}>
        <Tick on={checkable} />
        {checkable ? null : "own account"}
      </span>
      {[...row.links, ...row.pages].map(({ label, href }) => (
        <a
          key={href}
          href={href}
          className={LINK}
          {...(isExternal(href) || newTab ? { target: "_blank", rel: "noreferrer" } : {})}
        >
          {label}
          {isExternal(href) ? <span aria-hidden> ↗</span> : null}
        </a>
      ))}
    </p>
  );
}
