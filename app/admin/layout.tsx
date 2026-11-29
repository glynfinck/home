import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AdminExit, AdminMobileNav, AdminTree } from "@/components/admin/admin-nav";
import { AdminStatusLine } from "@/components/admin/admin-chrome";
import { RefreshSiteButton } from "@/components/admin/refresh-site-button";
import { Wordmark } from "@/components/site/wordmark";
import { adminNavCounts } from "@/lib/data/admin";
import { SelfExclusion } from "@/components/admin/self-exclusion";
import { getProfileSettings } from "@/lib/data/settings";
import { adminOnSiteNow } from "@/lib/data/visits";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * The admin as the site's root shell. It shares the site's typed address bar,
 * fonts, brand and status line; only the admin has the ROOT chip, the
 * `~/admin` file tree, the plotting grid and the `#` prompt on each page.
 */
export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile?.is_admin) redirect("/");

  const [counts, settings, onSite] = await Promise.all([
    adminNavCounts(),
    getProfileSettings(),
    adminOnSiteNow().catch(() => 0),
  ]);

  return (
    <div className="flex h-dvh overflow-hidden">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-border/60 bg-card/40 sm:flex">
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border/60 px-4">
          <Link href="/admin" className="font-mono text-sm font-medium">
            glyn<span className="text-brand">.dev</span>
          </Link>
          <span className="rounded-[4px] border border-brand/50 px-1.5 py-px font-mono text-[10px] font-medium tracking-wider text-brand">
            ROOT
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
          <AdminTree counts={counts} />
        </div>
        <div className="shrink-0 border-t border-border/60 px-2 py-3">
          <AdminExit />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border/60 bg-background/80 px-4 backdrop-blur-md sm:px-6">
          <Wordmark />
          <RefreshSiteButton />
          <AdminMobileNav counts={counts} />
        </header>
        <div className="admin-grid min-h-0 flex-1 overflow-y-auto">
          <main className="px-4 py-5 sm:px-6 sm:py-7 lg:px-8">{children}</main>
        </div>
        <SelfExclusion />
        <AdminStatusLine location={settings.location} timezone={settings.timezone} onSite={onSite} />
      </div>
    </div>
  );
}
