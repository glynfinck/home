import Link from "next/link";
import { Plus } from "lucide-react";

import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { AdminList, AdminListRow } from "@/components/admin/admin-list";
import { ADMIN_PAGES } from "@/components/admin/admin-pages";
import { LANE_COLOR } from "@/components/site/experience/branch-rows";
import { Tick } from "@/components/site/experience/proof";
import { Button } from "@/components/ui/button";
import { adminListExperience, adminListExperienceKinds } from "@/lib/data/admin";
import { adminOrder, formatWhen, hiddenBy, proofOf } from "@/lib/experience";

export default async function AdminExperiencePage() {
  const [records, kinds] = await Promise.all([adminListExperience(), adminListExperienceKinds()]);
  const rows = adminOrder(records, kinds);
  const kindNames = new Map(kinds.map((k) => [k.slug, k.name.toLowerCase()]));
  const titles = new Map(records.map((r) => [r.id, r.title]));
  const checkable = records.filter((r) => proofOf(r).links.length > 0).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminPageHeader
        {...ADMIN_PAGES.experience}
        actions={
          <>
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/experience/kinds">Kinds</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/admin/experience/new">
                <Plus className="size-4" /> New record
              </Link>
            </Button>
          </>
        }
      />
      <AdminList
        summary={`${records.length} records · ${checkable} checkable`}
        empty="No records yet. Add one, or ask Claude to."
      >
        {rows.map(({ rec, lane }) => {
          const hidden = rec.status === "published" ? hiddenBy(rec, records) : null;
          const page = rec.project ?? rec.paper ?? rec.post;
          return (
            <AdminListRow
              key={rec.id}
              href={`/admin/experience/${rec.id}`}
              status={rec.status}
              lead={
                <span
                  aria-hidden
                  className="flex h-6 w-9 items-center"
                  style={{ paddingLeft: (lane ?? 0) * 12 }}
                >
                  <span
                    className="size-2.5 rounded-full"
                    style={
                      lane === null
                        ? { boxShadow: "inset 0 0 0 1px var(--border)" }
                        : { background: LANE_COLOR[lane] }
                    }
                  />
                </span>
              }
              title={rec.title}
              meta={[
                kindNames.get(rec.kind) ?? rec.kind,
                rec.parent_id ? `under ${titles.get(rec.parent_id)}` : rec.organisation,
                hidden ? (
                  <span className="text-amber-700 dark:text-amber-300">
                    hidden until “{hidden.title}” is published
                  </span>
                ) : null,
              ]}
              aside={
                <>
                  <span>{page ? "has a page" : "opens in the row"}</span>
                  <span className="sm:w-16 sm:text-right">{formatWhen(rec.date)}</span>
                  <Tick on={proofOf(rec).links.length > 0} />
                </>
              }
            />
          );
        })}
      </AdminList>
    </div>
  );
}
