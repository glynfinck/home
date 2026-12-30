import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AdminPageOnTheWay } from "@/components/admin/admin-page-on-the-way";
import { AdminNavbar } from "@/components/admin/admin-nav";
import { AdminFooter } from "@/components/admin/admin-chrome";
import { adminNavCounts } from "@/lib/data/admin";
import { SelfExclusion } from "@/components/admin/self-exclusion";
import { getProfileSettings } from "@/lib/data/settings";
import { adminOnSiteNow } from "@/lib/data/visits";
import { allowed } from "@/lib/actions/guard";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * The admin is laid out as the public site is: the site's navbar, the page in
 * the site's column, the site's footer. Switching between the two changes the
 * content, not the furniture.
 *
 * What says "admin" is kept small: a hairline of the brand colour along the
 * top edge, the address itself (`glyn.dev/admin/…`), the `#` root prompt on
 * each page's command where the site uses `$`, and `root` in the footer.
 *
 * The page scrolls inside the frame rather than the document, so an editor
 * (EditorShell) can fill the space under the bar exactly.
 */
export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  if (!(await allowed("admin:read"))) redirect("/");

  const [counts, settings, onSite] = await Promise.all([
    adminNavCounts(),
    getProfileSettings(),
    adminOnSiteNow().catch(() => 0),
  ]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <div aria-hidden data-admin-cue="" className="h-0.5 shrink-0 bg-brand" />
      {/* Hidden while an editor is open: its own top row takes this place
          (`data-editor-shell`, see globals.css). */}
      <AdminNavbar counts={counts} />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
          <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10 sm:py-12">{children}</main>
          <AdminFooter
            name={settings.name}
            location={settings.location}
            timezone={settings.timezone}
            onSite={onSite}
          />
        </div>
        <AdminPageOnTheWay />
      </div>
      <SelfExclusion />
    </div>
  );
}
