import Link from "@/components/site/link";

import { CommandLine } from "@/components/site/command-line";
import { Footer } from "@/components/site/footer";
import { cn } from "@/lib/utils";

/**
 * The admin's footer is the site's footer: the same build line, copyright and
 * clock in the same places. Only the links differ: where the site lists rss
 * and its socials, the admin says it is running as root, how many people are
 * on the site right now, and links back to it.
 */
export function AdminFooter({
  name,
  location,
  timezone,
  onSite = 0,
}: {
  name: string;
  location: string;
  timezone: string;
  /** Distinct visitors on the public site in the last five minutes. */
  onSite?: number;
}) {
  return (
    <Footer
      name={name}
      location={location}
      timezone={timezone}
      className="mt-auto"
      links={
        <>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="admin-pulse size-1.5 rounded-full bg-brand" />
            root
          </span>
          {onSite > 0 ? (
            <Link
              href="/admin/analytics"
              className="text-foreground transition-colors duration-150 hover:text-brand"
            >
              {onSite} on site
            </Link>
          ) : null}
          <Link href="/" className="transition-colors duration-150 hover:text-foreground">
            view site
          </Link>
        </>
      }
    />
  );
}

/**
 * Every admin page opens the way a public index page does (`PageHeader`): the
 * shell command it stands for, then the title and the one-line description,
 * in the same type and spacing. The admin's command runs at the `#` root
 * prompt where the site's runs at `$`, and the page's actions sit on the
 * right (below the title on a phone).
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
      <header className="min-w-0">
        <CommandLine
          prompt="#"
          command={command}
          mode={loading ? "loading" : "static"}
          className="text-xs"
        />
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance">
          {title}
        </h1>
        {description ? (
          <p className="mt-3 max-w-2xl text-muted-foreground">{description}</p>
        ) : null}
      </header>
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
