"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Menu } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ScrollRow } from "@/components/admin/editor-shell";
import { ADMIN_NAV, type AdminNavItem } from "@/components/admin/nav-items";
import { RefreshSiteButton } from "@/components/admin/refresh-site-button";
import { AuthButton } from "@/components/site/auth-button";
import { LinkPending } from "@/components/site/route-progress";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { Wordmark } from "@/components/site/wordmark";
import type { AdminNavCounts } from "@/lib/data/admin";
import { cn } from "@/lib/utils";
import { useSitePathname } from "@/lib/use-site-pathname";

/**
 * Overview ("/admin") is a prefix of every admin route, so it must match
 * exactly; deeper sections match themselves and their children.
 */
function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The sections in their groups, for the gaps between them. */
function groups(): AdminNavItem[][] {
  const out: AdminNavItem[][] = [];
  for (const item of ADMIN_NAV) {
    const last = out.at(-1);
    if (last && last[0].group === item.group) last.push(item);
    else out.push([item]);
  }
  return out;
}

/** "3 new" comments is the one count that asks for something. */
function NewCount({ item, counts }: { item: AdminNavItem; counts: AdminNavCounts }) {
  if (!("count" in item) || item.count !== "newComments" || !counts.newComments) return null;
  return (
    <span className="font-mono text-[11px] text-amber-600 tabular-nums dark:text-amber-400">
      {counts.newComments}
      <span className="sr-only"> new</span>
    </span>
  );
}

/**
 * The admin's navbar: the public site's navbar with the admin's sections in a
 * second row under it.
 *
 * The first row is the site's own, piece for piece: the typed address on the
 * left (`glyn.dev/admin/posts`), then theme and account on the right, in the
 * same width and height, so following "Admin" from the account menu changes
 * the page and not the furniture. Where the site lists its four sections, the
 * admin links back to the site.
 *
 * The admin has thirteen sections, too many for that row, so they get a row of
 * their own in the site's link style, underlined in the brand colour like the
 * editors' tabs. Below `md` both rows fold into the site's menu button and its
 * full-screen sheet, as the public nav does.
 */
export function AdminNavbar({ counts }: { counts: AdminNavCounts }) {
  const pathname = useSitePathname();

  return (
    <header
      data-admin-bar=""
      className="shrink-0 border-b border-border/60 bg-background/80 backdrop-blur-md"
    >
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-6 px-6">
        <Wordmark />
        <Link
          href="/"
          className="hidden shrink-0 items-center gap-1 text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground md:flex"
        >
          View site <ArrowUpRight className="size-3.5" />
        </Link>
        <div className="flex shrink-0 items-center gap-1">
          <div className="hidden items-center gap-1 md:flex">
            <RefreshSiteButton variant="ghost" />
            <ThemeToggle />
            <AuthButton />
          </div>
          <AdminMobileNav counts={counts} />
        </div>
      </div>

      <nav aria-label="Admin" className="hidden md:block">
        <ScrollRow
          active={pathname}
          className="mx-auto w-full max-w-5xl"
          rowClassName="h-10 gap-3.5 px-6"
        >
          {groups().map((group, g) => (
            <React.Fragment key={group[0].href}>
              {g > 0 ? (
                <span aria-hidden className="h-3.5 w-px shrink-0 bg-border" />
              ) : null}
              {group.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex h-full shrink-0 items-center gap-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors duration-150 hover:text-foreground",
                      "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-brand after:opacity-0 after:transition-opacity",
                      active && "text-foreground after:opacity-100",
                    )}
                  >
                    {item.label}
                    <NewCount item={item} counts={counts} />
                    <LinkPending />
                  </Link>
                );
              })}
            </React.Fragment>
          ))}
        </ScrollRow>
      </nav>
    </header>
  );
}

/**
 * Below `md`: the site's menu button and full-screen sheet, with the admin's
 * sections in the site's large nav type and the section counts beside them.
 * Theme, refresh and account sit along the bottom, where the site keeps theme
 * and account.
 */
export function AdminMobileNav({ counts }: { counts: AdminNavCounts }) {
  const [open, setOpen] = React.useState(false);
  const pathname = useSitePathname();

  // On a laptop the section row is on screen, so Next prefetches each
  // section's loading state and a click shows its skeleton at once. On a phone
  // the links sit in this closed sheet, nothing prefetches, and a tap waited
  // for the whole page with nothing on screen. Prefetching here gives the
  // phone the same instant skeleton; for these dynamic routes it fetches only
  // the loading shell, not the data.
  const router = useRouter();
  React.useEffect(() => {
    if (!window.matchMedia("(max-width: 767px)").matches) return;
    for (const item of ADMIN_NAV) router.prefetch(item.href);
  }, [router]);

  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Open menu" className="md:hidden">
          <Menu className="size-4" />
        </Button>
      </SheetTrigger>
      <SheetContent side="top" className="w-full max-w-full gap-0 data-[side=top]:h-dvh">
        <SheetHeader>
          <SheetTitle className="text-left font-mono text-sm font-medium">
            glyn<span className="text-brand">.dev</span>
            <span className="font-normal text-muted-foreground">/admin</span>
          </SheetTitle>
        </SheetHeader>
        <nav aria-label="Admin" className="min-h-0 flex-1 overflow-y-auto px-6 pt-4 pb-6">
          {groups().map((group, g) => (
            <div key={group[0].href} className={cn("flex flex-col gap-3", g > 0 && "mt-7")}>
              {group.map((item) => {
                const active = isActive(pathname, item.href);
                const value = "count" in item ? counts[item.count] : 0;
                const isNew = "count" in item && item.count === "newComments";
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={close}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-baseline justify-between gap-4 text-xl font-medium tracking-tight text-muted-foreground transition-colors duration-150 hover:text-foreground",
                      active && "text-foreground",
                    )}
                  >
                    <span>
                      {item.label}
                      <LinkPending />
                    </span>
                    {value ? (
                      <span
                        className={cn(
                          "font-mono text-xs font-normal tabular-nums",
                          isNew ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground/70",
                        )}
                      >
                        {isNew ? `${value} new` : value}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <Separator />
        <div className="flex items-center justify-between gap-2 px-6 py-5">
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <RefreshSiteButton variant="ghost" />
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex items-center gap-1 text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground"
            >
              View site <ArrowUpRight className="size-3.5" />
            </Link>
            <AuthButton onNavigate={close} />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
