import Link from "@/components/site/link";
import { Plus } from "lucide-react";

import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { AdminList, AdminListRow } from "@/components/admin/admin-list";
import { ADMIN_PAGES } from "@/components/admin/admin-pages";
import { ExperienceRail, adminRailOf } from "@/components/admin/experience-rail";
import { withColors } from "@/components/site/experience/branch-rows";
import { Tick } from "@/components/site/experience/proof";
import { Button } from "@/components/ui/button";
import {
  adminBrokenLinks,
  adminListExperience,
  adminListExperienceBranches,
  adminListExperienceKinds,
} from "@/lib/data/admin";
import {
  adminOrder,
  drawnBranches,
  formatWhen,
  graphBranches,
  hiddenBy,
  proofOf,
} from "@/lib/experience";

export default async function AdminExperiencePage() {
  const [records, kinds, named, broken] = await Promise.all([
    adminListExperience(),
    adminListExperienceKinds(),
    adminListExperienceBranches(),
    adminBrokenLinks(),
  ]);
  const rows = adminOrder(records, kinds, named);
  const placed = rows.filter((row) => row.lane !== null);
  const rail = adminRailOf(placed);
  const branches = withColors(drawnBranches(placed, graphBranches(named)));
  const branchNames = new Map(named.map((b) => [b.id, b.name]));
  const kindNames = new Map(kinds.map((k) => [k.slug, k.name.toLowerCase()]));
  const titles = new Map(records.map((r) => [r.id, r.title]));
  const checkable = records.filter((r) => proofOf(r, broken).links.length > 0).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminPageHeader
        {...ADMIN_PAGES.experience}
        actions={
          <>
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/experience/graph">Graph</Link>
            </Button>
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
          const proof = proofOf(rec, broken);
          const hidden = rec.status === "published" ? hiddenBy(rec, records) : null;
          const page = rec.project ?? rec.paper ?? rec.post;
          return (
            <AdminListRow
              key={rec.id}
              href={`/admin/experience/${rec.id}`}
              status={rec.status}
              rail={
                <ExperienceRail
                  row={row}
                  last={(rows[i + 1]?.lane ?? null) === null}
                  rail={rail}
                  branches={branches}
                />
              }
              title={rec.title}
              meta={[
                kindNames.get(rec.kind) ?? rec.kind,
                rec.parent_id
                  ? `under ${titles.get(rec.parent_id)}`
                  : rec.branch_id
                    ? `on ${branchNames.get(rec.branch_id)}`
                    : rec.organisation,
              ]}
              warnings={[
                hidden && `hidden until “${hidden.title}” is published`,
                proof.broken.length > 0 &&
                  `${proof.broken.length === 1 ? "a proof link has" : `${proof.broken.length} proof links have`} stopped opening: ${proof.broken.map((l) => l.label).join(", ")}`,
              ]}
              aside={
                <>
                  <span>{page ? "has a page" : "opens in the row"}</span>
                  <span className="sm:w-16 sm:text-right">{formatWhen(rec.date)}</span>
                  <Tick on={proof.links.length > 0} />
                </>
              }
            />
          );
        })}
      </AdminList>
    </div>
  );
}
