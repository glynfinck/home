"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { ADMIN_NAV } from "@/components/admin/nav-items";
import { LinkPending } from "@/components/site/route-progress";
import type { AdminNavCounts } from "@/lib/data/admin";

/**
 * Overview ("/admin") is a prefix of every admin route, so it must match
 * exactly; deeper sections match themselves and their children.
 */
function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The admin nav as a file tree under `~/admin`, with tree connectors, a gap
 * between groups and a count per section. Shared by the laptop sidebar and the
 * full-screen phone menu, so the two never drift apart.
 */
export function AdminTree({
  counts,
  onNavigate,
  large = false,
}: {
  counts: AdminNavCounts;
  onNavigate?: () => void;
  large?: boolean;
}) {
  const pathname = usePathname();
  const last = ADMIN_NAV.length - 1;

  return (
    <nav aria-label="Admin" className="font-mono">
      <p className={cn("px-2 pb-1.5 text-muted-foreground", large ? "text-sm" : "text-xs")}>
        ~/admin
      </p>
      {ADMIN_NAV.map((item, i) => {
        const active = isActive(pathname, item.href);
        const value = "count" in item ? counts[item.count] : null;
        const isNew = "count" in item && item.count === "newComments";
        const gap = i > 0 && ADMIN_NAV[i - 1].group !== item.group;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-2 rounded-md px-2 transition-colors duration-150",
              large ? "py-2.5 text-base" : "py-1.5 text-[13px]",
              gap && (large ? "mt-4" : "mt-2.5"),
              active
                ? "bg-accent text-foreground"
                : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "w-3 shrink-0 text-muted-foreground/50",
                active && "text-brand",
              )}
            >
              {i === last ? "└" : "├"}
            </span>
            <span className="min-w-0 flex-1 truncate">{item.file}</span>
            {value ? (
              <span
                className={cn(
                  "shrink-0 text-[11px] tabular-nums",
                  isNew ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground/70",
                )}
              >
                {isNew ? `${value} new` : value}
              </span>
            ) : null}
            <LinkPending />
          </Link>
        );
      })}
    </nav>
  );
}

/** "$ exit → view site": leaves the root shell for the public site. */
export function AdminExit({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link
      href="/"
      onClick={onNavigate}
      className="block px-2 font-mono text-xs text-muted-foreground transition-colors duration-150 hover:text-foreground"
    >
      $ exit <span className="text-brand">→</span> view site
    </Link>
  );
}

/**
 * Below `sm` the sidebar becomes a full-screen menu holding the same tree,
 * opened from the top bar. It closes on navigation and on Escape.
 */
export function AdminMobileNav({ counts }: { counts: AdminNavCounts }) {
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();
  const [openedAt, setOpenedAt] = React.useState(pathname);

  // Close when the route changes underneath (back button, link elsewhere).
  if (open && openedAt !== pathname) {
    setOpen(false);
    setOpenedAt(pathname);
  }

  // On a laptop the sidebar's links are on screen, so Next prefetches each
  // section's loading state and a click shows its skeleton at once. On a phone
  // they sit in this closed menu, nothing prefetches, and a tap waited for the
  // whole page with nothing on screen. Prefetching here gives the phone the
  // same instant skeleton; for these dynamic routes it fetches only the
  // loading shell, not the data.
  const router = useRouter();
  React.useEffect(() => {
    if (!window.matchMedia("(max-width: 639px)").matches) return;
    for (const item of ADMIN_NAV) router.prefetch(item.href);
  }, [router]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        aria-label={open ? "Close admin menu" : "Open admin menu"}
        aria-expanded={open}
        onClick={() => {
          setOpenedAt(pathname);
          setOpen((value) => !value);
        }}
        className="grid size-9 shrink-0 place-items-center rounded-md border border-border/70 bg-card text-foreground sm:hidden"
      >
        {open ? <X className="size-4" /> : <Menu className="size-4" />}
      </button>
      {/* Portalled: the header's backdrop blur would otherwise become the
          containing block and clip a fixed overlay to the header. */}
      {open ? createPortal(
        <div className="admin-grid fixed inset-x-0 top-14 bottom-0 z-50 flex flex-col bg-background sm:hidden">
          <div className="admin-rise min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-6">
            <AdminTree counts={counts} large onNavigate={() => setOpen(false)} />
          </div>
          <div className="border-t border-border/60 px-4 py-4">
            <AdminExit onNavigate={() => setOpen(false)} />
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
