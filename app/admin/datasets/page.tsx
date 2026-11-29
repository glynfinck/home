import Link from "next/link";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { AdminList, AdminListRow } from "@/components/admin/admin-list";
import { adminListDatasets } from "@/lib/data/admin";
import { formatDate } from "@/lib/format";

export default async function AdminDatasetsPage() {
  const datasets = await adminListDatasets();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminPageHeader
        command="ls datasets"
        title="Datasets"
        description="The tables figures are drawn from. Import a CSV or JSON file and every chart bound to the dataset picks it up."
        actions={
          <Button asChild size="sm">
            <Link href="/admin/datasets/new">
              <Plus className="size-4" /> New dataset
            </Link>
          </Button>
        }
      />
      <AdminList
        summary={`${datasets.length} datasets`}
        hint="rows · version"
        empty="No datasets yet. Import the first one."
      >
        {datasets.map((dataset) => (
          <AdminListRow
            key={dataset.id}
            href={`/admin/datasets/${dataset.id}`}
            status={dataset.status}
            title={dataset.name}
            meta={[dataset.slug, `updated ${formatDate(dataset.updated_at)}`]}
            aside={
              <>
                <span>{dataset.rowCount.toLocaleString("en-US")} rows</span>
                <span>
                  v{dataset.currentVersion ?? "–"}
                  {dataset.versionCount > 1 ? ` of ${dataset.versionCount}` : ""}
                </span>
              </>
            }
          />
        ))}
      </AdminList>
    </div>
  );
}
