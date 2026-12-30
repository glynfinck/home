import Link from "next/link";
import { Suspense } from "react";

import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { QuestionsBodySkeleton } from "@/components/admin/admin-skeletons";
import { questionsPage } from "@/components/admin/admin-pages";
import { AnalyticsToolbar } from "@/components/admin/analytics-toolbar";
import { ConversationCard } from "@/components/admin/conversation-card";
import { Kpi, KpiStrip, RankCard } from "@/components/admin/stats";
import { LIST, ListPages, Source } from "@/components/admin/visit-parts";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { adminGetQuestions, type AdminQuestions } from "@/lib/data/visits";
import { filterHref, narrows, readFilter, type NarrowedBy, type Shown, type VisitFilter } from "@/lib/visit-filter";
import { countryName } from "@/lib/visit-stats";

const PATH = "/admin/analytics/questions";

const LISTS: Record<Shown, { label: string; empty: string }> = {
  all: { label: "Asked", empty: "No visitor has asked anything in this time." },
  unsure: { label: "No answer", empty: "It has had an answer to everything." },
  refused: { label: "Refused", empty: "Nobody has been turned away." },
  mine: { label: "Yours", empty: "You haven't asked it anything in this time." },
};

export default async function QuestionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filter = readFilter(await searchParams);
  return (
    <div>
      <AdminPageHeader {...questionsPage(filter.days)} />
      <AnalyticsToolbar part="questions" />
      {/* As on the Visits page: a new range shows its skeleton, a search doesn't. */}
      <Suspense key={filter.days} fallback={<QuestionsBodySkeleton />}>
        <QuestionsBody filter={filter} />
      </Suspense>
    </div>
  );
}

const dollars = (amount: number) => `$${amount.toFixed(amount > 0 && amount < 0.995 ? 3 : 2)}`;

async function QuestionsBody({ filter }: { filter: VisitFilter }) {
  const questions = await adminGetQuestions(filter);
  const { askers, counts, refused, labels, conversations } = questions;
  const narrowTo = (name: NarrowedBy) => (key: string | null) => filterHref(PATH, filter, { [name]: key });
  const other = counts.refused - refused.limit - refused.bot;
  const unit = "people · questions";

  return (
    <>
      <KpiStrip>
        <Kpi i={0} label="questions" value={counts.all} note={`from ${askers} ${askers === 1 ? "person" : "people"}`} />
        <Kpi
          i={1}
          label="no answer"
          value={counts.unsure}
          note={
            counts.unsure
              ? `${Math.round((counts.unsure / counts.all) * 100)}% wanted something the site doesn't say`
              : "nothing the site doesn't say"
          }
          href={filterHref(PATH, filter, { show: "unsure" })}
        />
        <Kpi
          i={2}
          label="refused"
          value={counts.refused}
          note={`${refused.limit} limit · ${refused.bot} bot · ${other} failed`}
          href={filterHref(PATH, filter, { show: "refused" })}
        />
        <Kpi i={3} label="cost" value={dollars(questions.cost)} note={`and ${dollars(questions.costOfMine)} for yours`} />
      </KpiStrip>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <RankCard
          i={4}
          title="Where they came from"
          unit={unit}
          rows={questions.sources}
          render={(key) => <Source source={key} labels={labels} />}
          href={narrowTo("from")}
          active={filter.from}
          empty="Nobody yet."
        />
        <RankCard
          i={5}
          title="Asked on"
          unit={unit}
          rows={questions.pages}
          href={narrowTo("page")}
          active={filter.page}
          empty="Nobody yet."
        />
        <RankCard
          i={6}
          title="Countries"
          unit={unit}
          rows={questions.countries}
          render={countryName}
          href={narrowTo("country")}
          active={filter.country}
          empty="Nobody yet."
        />
      </div>

      <div {...LIST} />
      <section className="admin-rise mt-8" style={{ "--i": 7 } as React.CSSProperties}>
        <Tabs value={filter.show}>
          <TabsList aria-label="Which questions" className="max-sm:flex max-sm:w-full">
            {Object.entries(LISTS).map(([show, { label }]) => (
              <TabsTrigger key={show} value={show} className="gap-1 px-1 text-xs sm:px-3" asChild>
                <Link href={filterHref(PATH, filter, { show: show as Shown })} scroll={false}>
                  {label} <span className="font-mono tabular-nums opacity-70">{counts[show as Shown]}</span>
                </Link>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="mt-4 grid gap-4">
          {conversations.rows.map((conversation) => (
            <ConversationCard key={conversation.id} conversation={conversation} labels={labels} q={filter.q} />
          ))}
          {conversations.total === 0 ? <Nothing filter={filter} counts={counts} /> : null}
        </div>
        <ListPages list={conversations} href={(list) => filterHref(PATH, filter, { list })} />
      </section>
    </>
  );
}

function Nothing({ filter, counts }: { filter: VisitFilter; counts: AdminQuestions["counts"] }) {
  const further = filter.days < 365 ? filterHref(PATH, filter, { days: 365 }) : null;
  return (
    <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-balance text-muted-foreground">
      {narrows(filter) ? "No questions match that." : LISTS[filter.show].empty}{" "}
      {further ? (
        <Link href={further} className="text-brand hover:underline">
          Look through the whole year
        </Link>
      ) : null}
      {filter.show === "all" && counts.mine > 0 ? (
        <>
          {further ? ", or " : null}
          <Link href={filterHref(PATH, filter, { show: "mine" })} className="text-brand hover:underline">
            {further ? "see" : "See"} the {counts.mine} you asked
          </Link>
        </>
      ) : null}
      {further || (filter.show === "all" && counts.mine > 0) ? "." : null}
    </p>
  );
}
