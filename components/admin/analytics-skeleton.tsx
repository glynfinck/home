"use client";

import { useSearchParams } from "next/navigation";

import { AdminHeaderSkeleton, AnalyticsBodySkeleton } from "@/components/admin/admin-skeletons";
import {
  ANALYTICS_RANGES,
  analyticsDays,
  analyticsPage,
} from "@/components/admin/admin-pages";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Analytics while it loads. A client component only because its command names
 * the range being loaded (`--days 7` after clicking 7d) and a loading file is
 * not handed the search params; it reads them the same way the page does.
 */
export function AnalyticsSkeleton() {
  const days = analyticsDays(useSearchParams().get("days"));
  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <AdminHeaderSkeleton page={analyticsPage(days)} />
        {/* The range tabs: a 32px list, about 42px a range. */}
        <Skeleton
          className="h-8"
          style={{ width: `${ANALYTICS_RANGES.length * 2.625 + 0.25}rem` }}
        />
      </div>
      <AnalyticsBodySkeleton announce={false} />
    </div>
  );
}
