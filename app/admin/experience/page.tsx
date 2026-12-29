import Link from "next/link";
import { Plus } from "lucide-react";

import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { AdminList, AdminListRow } from "@/components/admin/admin-list";
import { ADMIN_PAGES } from "@/components/admin/admin-pages";
import { ExperienceRail } from "@/components/admin/experience-rail";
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
        {rows.map((row, i) => {
          const { rec } = row;
          const hidden = rec.status === "published" ? hiddenBy(rec, records) : null;
          const page = rec.project ?? rec.paper ?? rec.post;
          return (
            <AdminListRow
              key={rec.id}
              href={`/admin/experience/${rec.id}`}
              status={rec.status}
              rail={<ExperienceRail row={row} last={(rows[i + 1]?.lane ?? null) === null} />}
              title={rec.title}
              meta={[
                kindNames.get(rec.kind) ?? rec.kind,
                rec.parent_id ? `under ${titles.get(rec.parent_id)}` : rec.organisation,
                hidden ? (
                  <span className="block whitespace-normal text-amber-700 dark:text-amber-300">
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
