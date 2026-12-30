import Link from "@/components/site/link";
import { Suspense } from "react";

import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { AdminList } from "@/components/admin/admin-list";
import { AnalyticsBodySkeleton, VisitsListSkeleton } from "@/components/admin/admin-skeletons";
import { analyticsPage } from "@/components/admin/admin-pages";
import { WhileItChanges } from "@/components/admin/analytics-loads";
import { AnalyticsToolbar } from "@/components/admin/analytics-toolbar";
import { Kpi, KpiStrip, RankCard } from "@/components/admin/stats";
import { LIST, ListPages, Source, Trail, whereabouts } from "@/components/admin/visit-parts";
import { VisitsChart } from "@/components/admin/visits-chart";
import { adminGetAnalytics } from "@/lib/data/admin";
import { adminGetTraffic } from "@/lib/data/visits";
import { formatDateTime } from "@/lib/format";
import { filterHref, narrows, readFilter, type NarrowedBy, type VisitFilter } from "@/lib/visit-filter";
import { DEVICES, countryName, linkSource, rank, trailOf, type Visit } from "@/lib/visit-stats";

const PATH = "/admin/analytics";

/** Rows in each ranking. */
const RANKED = 6;

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filter = readFilter(await searchParams);

  return (
    <div>
      <AdminPageHeader {...analyticsPage(filter.days)} />
      <AnalyticsToolbar part="visits" />

      {/* The route's loading.tsx doesn't show for a change after the "?", and
          this fallback only once the server answers. WhileItChanges shows the
          same skeleton from the tap until then. */}
      <WhileItChanges part="body" skeleton={<AnalyticsBodySkeleton />}>
        <Suspense key={filter.days} fallback={<AnalyticsBodySkeleton />}>
          <AnalyticsBody filter={filter} />
        </Suspense>
      </WhileItChanges>
    </div>
  );
}

async function AnalyticsBody({ filter }: { filter: VisitFilter }) {
  const [traffic, downloads] = await Promise.all([adminGetTraffic(filter), adminGetAnalytics(filter.days)]);
  const { labels, questions } = traffic;
  const narrowed = narrows(filter);
  const change =
    traffic.previousWeek > 0
      ? Math.round(((traffic.lastWeek - traffic.previousWeek) / traffic.previousWeek) * 100)
      : null;
  const totalDownloads = downloads.recentPaperDownloads + downloads.recentResumeDownloads;
  const narrowTo = (name: NarrowedBy, wrap = (key: string) => key) => (key: string | null) =>
    filterHref(PATH, filter, { [name]: key && wrap(key) });
  const range = filter.days === 365 ? "1y" : `${filter.days}d`;

  return (
    <>
      <KpiStrip>
        <Kpi
          i={0}
          label={`visitors ${range}`}
          value={traffic.visitors}
          note={
            change === null
              ? `${traffic.lastWeek} in the last 7 days`
              : `${change >= 0 ? "+" : ""}${change}% this week on last`
          }
        />
        <Kpi
          i={1}
          label="on site now"
          value={traffic.onSiteNow}
          note={`${traffic.today} today`}
          live={traffic.onSiteNow > 0}
        />
        <Kpi
          i={2}
          label={`questions ${range}`}
          value={questions.asked}
          note={questions.asked ? `${questions.unsure} it couldn't answer` : "asked in the chat"}
          href={filterHref(`${PATH}/questions`, filter)}
        />
        <Kpi
          i={3}
          label={`downloads ${range}`}
          value={totalDownloads}
          note={
            narrowed
              ? "everyone's, not only these"
              : `${downloads.recentPaperDownloads} papers · ${downloads.recentResumeDownloads} resume${downloads.botDownloads ? ` · ${downloads.botDownloads} bot${downloads.botDownloads === 1 ? "" : "s"} not counted` : ""}`
          }
        />
      </KpiStrip>

      <section
        className="admin-rise mt-4 rounded-xl border border-border/70 bg-card p-4 sm:p-5"
        style={{ "--i": 4 } as React.CSSProperties}
      >
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-mono text-[11px] font-medium tracking-wider uppercase">Visitors per day</h2>
          <span className="font-mono text-[11px] text-muted-foreground">
            {traffic.views.toLocaleString("en-US")} {traffic.views === 1 ? "page" : "pages"} read · {Math.round(traffic.mobileShare * 100)}% on phones
          </span>
        </div>
        {traffic.views > 0 ? (
          <VisitsChart series={traffic.series} />
        ) : (
          <p className="py-10 text-center text-sm text-muted-foreground">
            {narrowed ? "No visits match that." : "No visits in this time."}
          </p>
        )}
      </section>

      {/* The same visits counted six ways, side by side. The longer lists share
          a line, and on a phone the two narrow ones do. */}
      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <RankCard
          i={5}
          className="max-md:col-span-2"
          title="Where they came from"
          rows={traffic.sources.slice(0, RANKED)}
          render={(key) => <Source source={key} labels={labels} />}
          href={narrowTo("from")}
          active={filter.from}
          empty="Nobody yet."
        />
        <RankCard
          i={6}
          className="max-md:col-span-2"
          title="Pages"
          rows={traffic.pages.slice(0, RANKED)}
          href={narrowTo("page")}
          active={filter.page}
          empty="No pages read."
        />
        <RankCard
          i={7}
          narrow
          className="max-md:order-1"
          title="Countries"
          rows={traffic.countries.slice(0, RANKED)}
          render={(key) => (
            <>
              <span className="max-md:hidden">{countryName(key)}</span>
              <span className="md:hidden" title={countryName(key)}>
                {key}
              </span>
            </>
          )}
          href={narrowTo("country")}
          active={filter.country}
          empty="Vercel adds the country, so there is none when it runs elsewhere."
        />
        <RankCard
          i={8}
          className="max-md:col-span-2"
          title="Share links"
          rows={traffic.links.slice(0, RANKED)}
          render={(key) => labels.get(linkSource(key)) ?? linkSource(key)}
          href={narrowTo("from", linkSource)}
          active={filter.from?.replace(linkSource(""), "")}
          empty="No visits from share links."
          action={
            <Link href="/admin/links" className="shrink-0 font-mono text-[11px] text-brand hover:underline">
              manage →
            </Link>
          }
        />
        <RankCard
          i={9}
          className="max-md:col-span-2"
          title="Downloads"
          unit="downloads"
          rows={rank(downloads.events.map((d) => ({ key: d.label, visitor: d.id }))).map(({ key, visitors }) => ({
            key,
            visitors,
          }))}
          empty="No downloads."
        />
        <RankCard
          i={10}
          narrow
          className="max-md:order-1"
          title="Devices"
          rows={traffic.devices}
          render={(key) => DEVICES[key as keyof typeof DEVICES]}
          href={narrowTo("device")}
          active={filter.device}
          empty="Nobody yet."
        />
      </div>

      <div {...LIST} />
      <WhileItChanges part="list" skeleton={<VisitsListSkeleton rows={traffic.visits.rows.length} />}>
        <AdminList
          className="mt-10"
          summary={`${traffic.visits.total.toLocaleString("en-US")} ${traffic.visits.total === 1 ? "visit" : "visits"}`}
          hint="newest first, times in UTC"
          empty={narrowed ? "No visits match that. Take a filter off, or look further back." : "No visits in this time."}
        >
          {traffic.visits.rows.map((visit) => (
            <VisitRow key={visit.visitor} visit={visit} labels={labels} filter={filter} />
          ))}
        </AdminList>
        <ListPages list={traffic.visits} href={(list) => filterHref(PATH, filter, { list })} />
      </WhileItChanges>
    </>
  );
}

/** One person's day: where from, the pages in order, and what they asked. */
function VisitRow({ visit, labels, filter }: { visit: Visit; labels: Map<string, string>; filter: VisitFilter }) {
  const minutes = Math.round((Date.parse(visit.end) - Date.parse(visit.start)) / 60_000);
  const stayed = minutes < 1 ? null : minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
  const asked = visit.questions.filter((q) => !q.mine).length;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 py-3.5 sm:gap-x-6">
      <p className="min-w-0 text-sm font-medium">
        <Source source={visit.sources[0]} labels={labels} q={filter.q} />
      </p>
      <p className="font-mono text-xs text-right leading-5 text-muted-foreground tabular-nums">
        {[formatDateTime(visit.start), stayed].filter(Boolean).join(" · ")}
      </p>
      <p className="min-w-0 max-sm:col-span-2">
        <Trail pages={trailOf(visit.views)} q={filter.q} />
      </p>
      <p className="font-mono text-xs leading-5 text-muted-foreground sm:text-right">
        {whereabouts(visit.country, visit.device)}
      </p>
      {asked > 0 ? (
        <Link
          href={filterHref(`${PATH}/questions`, filter, { visitor: visit.visitor, q: "", from: null, page: null, country: null, device: null })}
          className="w-fit font-mono text-xs leading-5 text-brand hover:underline max-sm:justify-self-end"
        >
          asked {asked} {asked === 1 ? "question" : "questions"} →
        </Link>
      ) : null}
    </div>
  );
}
