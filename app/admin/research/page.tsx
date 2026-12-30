import Link from "@/components/site/link";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { ADMIN_PAGES } from "@/components/admin/admin-pages";
import { AdminList, AdminListRow } from "@/components/admin/admin-list";
import { adminListPapers } from "@/lib/data/admin";
import { formatDate } from "@/lib/format";

export default async function AdminResearchPage() {
  const papers = await adminListPapers();
  const published = papers.filter((paper) => paper.status === "published").length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminPageHeader
        {...ADMIN_PAGES.research}
        actions={
          <Button asChild size="sm">
            <Link href="/admin/research/new">
              <Plus className="size-4" /> New paper
            </Link>
          </Button>
        }
      />
      <AdminList
        summary={`${papers.length} papers · ${published} published`}
        hint="downloads · all time"
        empty="No papers yet."
      >
        {papers.map((paper) => (
          <AdminListRow
            key={paper.id}
            href={`/admin/research/${paper.id}`}
            status={paper.status}
            title={paper.title}
            meta={[
              `/research/${paper.slug}`,
              paper.published_at ? formatDate(paper.published_at) : `edited ${formatDate(paper.updated_at)}`,
            ]}
            aside={<span>{paper.download_count.toLocaleString("en-US")} downloads</span>}
          />
        ))}
      </AdminList>
    </div>
  );
}
