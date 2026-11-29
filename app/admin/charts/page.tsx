import Link from "next/link";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { AdminList, AdminListRow } from "@/components/admin/admin-list";
import { adminListCharts } from "@/lib/data/admin";
import { formatDate } from "@/lib/format";

export default async function AdminChartsPage() {
  const charts = await adminListCharts();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminPageHeader
        command="ls charts"
        title="Charts"
        description={
          <>
            Figure specs. Drop one into an article with{" "}
            <code className="font-mono text-xs">&lt;Chart slug=&quot;…&quot; /&gt;</code>.
          </>
        }
        actions={
          <Button asChild size="sm">
            <Link href="/admin/charts/new">
              <Plus className="size-4" /> New chart
            </Link>
          </Button>
        }
      />
      <AdminList summary={`${charts.length} charts`} empty="No charts yet.">
        {charts.map((chart) => (
          <AdminListRow
            key={chart.id}
            href={`/admin/charts/${chart.id}`}
            status={chart.status}
            title={chart.title}
            meta={[chart.slug, `updated ${formatDate(chart.updated_at)}`]}
            aside={chart.interactive ? <span>interactive</span> : null}
          />
        ))}
      </AdminList>
    </div>
  );
}
