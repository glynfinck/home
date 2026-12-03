import { DeployAge, LocalClock } from "@/components/site/status-clock";
import { CommandLine } from "@/components/site/command-line";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The admin's status line: the same build facts as the site footer (commit,
 * deploy age, the owner's clock), on one line pinned under the work area.
 */
export function AdminStatusLine({
  location,
  timezone,
  onSite = 0,
}: {
  location: string;
  timezone: string;
  /** Distinct visitors on the public site in the last five minutes. */
  onSite?: number;
}) {
  const sha = process.env.BUILD_SHA;
  const ref = process.env.BUILD_REF;
  const builtAt = process.env.BUILD_TIME;
  const city = location.split(",")[0].trim();

  return (
    <footer
      data-admin-status=""
      className="flex h-8 shrink-0 items-center gap-3 border-t border-border/60 bg-card/60 px-4 font-mono text-[11px] whitespace-nowrap text-muted-foreground"
    >
      <span className="shrink-0 rounded-sm bg-brand px-1.5 py-px font-medium text-background">
        glyn.dev
      </span>
      {sha ? (
        <span className="hidden shrink-0 gap-[1ch] sm:flex">
          {ref ? <span className="max-w-[16ch] truncate text-foreground">{ref}</span> : null}
          {sha}
        </span>
      ) : null}
      {builtAt ? (
        <span className="hidden min-w-0 truncate sm:inline">
          deployed <DeployAge iso={builtAt} fallback={formatDate(builtAt)} />
        </span>
      ) : null}
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="admin-pulse size-1.5 rounded-full bg-brand" />
        root
      </span>
      {onSite > 0 ? (
        <a href="/admin/analytics" className="shrink-0 text-foreground hover:text-brand">
          {onSite} on site
        </a>
      ) : null}
      <span className="flex-1" />
      {timezone ? (
        <span className="shrink-0">
          {city ? `${city} ` : null}
          <LocalClock timeZone={timezone} />
        </span>
      ) : null}
    </footer>
  );
}

/**
 * Every admin page opens the same way: the shell command it stands for after a
 * `#` root prompt, then the title in the article serif and the page's actions
 * on the right (below the title on a phone).
 *
 * Its `loading.tsx` draws this same header with `loading` set: the command
 * types out with the caret left blinking while the data comes in, and the
 * action buttons are skeletons. The loaded page then draws it settled, with
 * nothing typed or faded in a second time, so the header holds still through
 * the swap and only the content below it changes. Both read the command and
 * title from `ADMIN_PAGES`, so they cannot drift apart.
 */
export function AdminPageHeader({
  command,
  title,
  description,
  actions,
  loading = false,
  className,
}: {
  command: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  loading?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        <CommandLine
          prompt="#"
          command={command}
          mode={loading ? "loading" : "static"}
          className="text-xs"
        />
        <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-balance sm:text-[34px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div
          className={cn(
            "flex shrink-0 flex-wrap items-center gap-2",
            !loading && "admin-rise",
          )}
          style={{ "--i": 2 } as React.CSSProperties}
        >
          {actions}
        </div>
      ) : null}
    </div>
  );
}
