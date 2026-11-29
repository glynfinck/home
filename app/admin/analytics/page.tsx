import Link from "next/link";
import { Suspense } from "react";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { AnalyticsBodySkeleton } from "@/components/admin/admin-skeletons";
import {
  ANALYTICS_RANGES,
  analyticsDays,
  analyticsPage,
} from "@/components/admin/admin-pages";
import { VisitsChart } from "@/components/admin/visits-chart";
import { adminGetAnalytics } from "@/lib/data/admin";
import {
  adminGetVisits,
  adminListShareLinks,
  type Ranked,
} from "@/lib/data/visits";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const days = analyticsDays((await searchParams).days);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <AdminPageHeader
          {...analyticsPage(days)}
        />
        <Tabs value={String(days)}>
          <TabsList aria-label="Date range">
            {ANALYTICS_RANGES.map((range) => (
              <TabsTrigger
                key={range}
                value={String(range)}
                className="px-2.5 font-mono text-xs"
                asChild
              >
                <Link href={`/admin/analytics?days=${range}`}>{range}d</Link>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {/* Switching the range keeps you on this route, so the route's
          loading.tsx does not show again. Keyed on the range, this boundary
          is a new one for each, so the header and tabs switch at once and
          the numbers below fall back to their skeleton while they load. */}
      <Suspense key={days} fallback={<AnalyticsBodySkeleton />}>
        <AnalyticsBody days={days} />
      </Suspense>
    </div>
  );
}

async function AnalyticsBody({ days }: { days: number }) {
  const [visits, downloads, links] = await Promise.all([
    adminGetVisits(days),
    adminGetAnalytics(days),
    adminListShareLinks(),
  ]);
  const labels = new Map(links.map((l) => [l.code, l.label]));
  const change =
    visits.previousWeek > 0
      ? Math.round(
          ((visits.lastWeek - visits.previousWeek) / visits.previousWeek) * 100,
        )
      : null;
  const totalDownloads =
    downloads.recentPaperDownloads + downloads.recentResumeDownloads;

  return (
    <>
      <section className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border/70 bg-border/70 lg:grid-cols-4">
        <Kpi
          i={0}
          label="on site now"
          value={visits.onSiteNow}
          note="last 5 minutes"
          live={visits.onSiteNow > 0}
        />
        <Kpi
          i={1}
          label="visitors today"
          value={visits.today}
          note="unique, UTC day"
        />
        <Kpi
          i={2}
          label="visitors 7d"
          value={visits.lastWeek}
          note={
            change === null
              ? "no week before to compare"
              : `${change >= 0 ? "+" : ""}${change}% on the week before`
          }
        />
        <Kpi
          i={3}
          label={`downloads ${days}d`}
          value={totalDownloads}
          note={`${downloads.recentPaperDownloads} papers · ${downloads.recentResumeDownloads} resume${downloads.botDownloads ? ` · ${downloads.botDownloads} bot${downloads.botDownloads === 1 ? "" : "s"} not counted` : ""}`}
        />
      </section>

      <section
        className="admin-rise mt-4 rounded-xl border border-border/70 bg-card p-4 sm:p-5"
        style={{ "--i": 4 } as React.CSSProperties}
      >
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-mono text-[11px] font-medium tracking-wider uppercase">
            Visitors per day
          </h2>
          <span className="font-mono text-[11px] text-muted-foreground">
            {visits.visitors.toLocaleString("en-US")} visitors ·{" "}
            {visits.views.toLocaleString("en-US")} views ·{" "}
            {Math.round(visits.mobileShare * 100)}% on phones
          </span>
        </div>
        {visits.views > 0 ? (
          <VisitsChart series={visits.series} />
        ) : (
          <p className="py-10 text-center text-sm text-muted-foreground">
            No visits recorded yet. They start the moment this is deployed.
          </p>
        )}
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <RankCard
          i={5}
          title="Top pages"
          rows={visits.pages}
          render={(key) => (
            <Link href={key} className="hover:text-brand">
              {key}
            </Link>
          )}
          empty="No pages viewed yet."
        />
        <RankCard
          i={6}
          title="Where they came from"
          rows={visits.referrers}
          render={(key) => key}
          empty="No outside referrers yet. Direct visits and our own links aren't listed."
        />
        <RankCard
          i={7}
          title="Share links"
          rows={visits.links}
          render={(key) => (
            <span>
              {labels.get(key) ?? key}{" "}
              <span className="font-mono text-[11px] text-muted-foreground">
                /r/{key}
              </span>
            </span>
          )}
          empty="No visits from share links yet."
          action={
            <Link
              href="/admin/links"
              className="font-mono text-[11px] text-brand hover:underline"
            >
              manage →
            </Link>
          }
        />
        <RankCard
          i={8}
          title="Countries"
          rows={visits.countries}
          render={(key) => <span className="font-mono">{key}</span>}
          empty="Country comes from the edge, so it only appears in production."
        />
      </div>
    </>
  );
}

function Kpi({
  label,
  value,
  note,
  live,
  i,
}: {
  label: string;
  value: number;
  note: string;
  live?: boolean;
  i: number;
}) {
  return (
    <div
      className="admin-rise grid gap-1 bg-card px-4 py-3.5"
      style={{ "--i": i } as React.CSSProperties}
    >
      <span className="flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
        {live ? (
          <span className="admin-pulse size-1.5 rounded-full bg-brand" />
        ) : null}
        {label}
      </span>
      <span className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
        {value.toLocaleString("en-US")}
      </span>
      <span className="font-mono text-[11px] text-pretty text-muted-foreground">
        {note}
      </span>
    </div>
  );
}

function RankCard({
  title,
  rows,
  render,
  empty,
  action,
  i,
}: {
  title: string;
  rows: Ranked[];
  render: (key: string) => React.ReactNode;
  empty: string;
  action?: React.ReactNode;
  i: number;
}) {
  const max = Math.max(1, ...rows.map((r) => r.visitors));
  return (
    <section
      className="admin-rise overflow-hidden rounded-xl border border-border/70 bg-card"
      style={{ "--i": i } as React.CSSProperties}
    >
      <header className="flex items-baseline justify-between gap-3 border-b border-border/70 px-4 py-2.5">
        <h2 className="font-mono text-[11px] font-medium tracking-wider uppercase">
          {title}
        </h2>
        {action ?? (
          <span className="font-mono text-[11px] text-muted-foreground">
            visitors · views
          </span>
        )}
      </header>
      {rows.length > 0 ? (
        <ul className="divide-y divide-border/50">
          {rows.slice(0, 8).map((row) => (
            <li key={row.key} className="relative px-4 py-2 text-sm">
              <span
                aria-hidden
                className="absolute inset-y-1 left-0 rounded-r bg-brand/10"
                style={{ width: `${(row.visitors / max) * 100}%` }}
              />
              <span className="relative flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate">{render(row.key)}</span>
                <span className="shrink-0 font-mono text-xs tabular-nums">
                  {row.visitors}
                  <span className="text-muted-foreground"> · {row.views}</span>
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 py-6 text-sm text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}
