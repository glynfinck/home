"use client";

import { useSearchParams } from "next/navigation";

import {
  AdminHeaderSkeleton,
  AnalyticsBodySkeleton,
  QuestionsBodySkeleton,
} from "@/components/admin/admin-skeletons";
import { analyticsPage, questionsPage } from "@/components/admin/admin-pages";
import { AnalyticsToolbar, type AnalyticsPart } from "@/components/admin/analytics-toolbar";
import { readFilter } from "@/lib/visit-filter";

/**
 * Either half of Analytics while it loads. A client component only because
 * its command names the range being loaded (`--days 7` after clicking 7d) and
 * a loading file is not handed the search params; it reads them the same way
 * the page does. The range, the tabs and the search are the real ones.
 */
export function AnalyticsSkeleton({ part }: { part: AnalyticsPart }) {
  const { days } = readFilter(useSearchParams());
  return (
    <div>
      <AdminHeaderSkeleton page={part === "visits" ? analyticsPage(days) : questionsPage(days)} />
      <AnalyticsToolbar part={part} />
      {part === "visits" ? <AnalyticsBodySkeleton announce={false} /> : <QuestionsBodySkeleton announce={false} />}
    </div>
  );
}
