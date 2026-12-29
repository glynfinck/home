import Link from "next/link";
import { Plus } from "lucide-react";

import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { AdminList, AdminListRow } from "@/components/admin/admin-list";
import { ADMIN_PAGES } from "@/components/admin/admin-pages";
import { Tick } from "@/components/proto/bits";
import { LANE_COLOR, place } from "@/components/proto/branches";
import { KINDS } from "@/components/proto/kinds";
import { RECORDS, whenOf } from "@/components/proto/records";
import { Button } from "@/components/ui/button";

export default function AdminExperiencePage() {
  const rows = place(RECORDS);
  const checkable = rows.filter((p) => p.rec.links).length;
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminPageHeader
        {...ADMIN_PAGES.experience}
        actions={
          <>
            <Button size="sm" variant="outline">Kinds</Button>
            <Button asChild size="sm">
              <Link href="/admin/experience/new">
                <Plus className="size-4" /> New record
              </Link>
            </Button>
          </>
        }
      />
      <AdminList summary={`${rows.length} records · ${checkable} checkable`} empty="No records yet.">
        {rows.map(({ rec, lane }) => (
          <AdminListRow
            key={rec.id}
            href={`/admin/experience/${rec.id}`}
            status="published"
            lead={
              <span aria-hidden className="flex h-6 w-9 items-center" style={{ paddingLeft: lane * 12 }}>
                <span className="size-2.5 rounded-full" style={{ background: LANE_COLOR[lane] }} />
              </span>
            }
            title={rec.title}
            meta={[
              KINDS[rec.kind].label.toLowerCase(),
              rec.parent ? `under ${RECORDS.find((r) => r.id === rec.parent)?.title}` : (rec.org ?? null),
            ]}
            aside={
              <>
                <span>{rec.links || rec.page === "project page" ? "has a page" : "opens in the row"}</span>
                <span className="sm:w-16 sm:text-right">{whenOf(rec.date)}</span>
                <Tick on={Boolean(rec.links)} />
              </>
            }
          />
        ))}
      </AdminList>
    </div>
  );
}
