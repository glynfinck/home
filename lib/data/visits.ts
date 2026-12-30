import "server-only";

import { unstable_noStore } from "next/cache";

import { adminDb } from "@/lib/actions/guard";
import type { DbClient } from "@/lib/supabase/server";
import type { VisitFilter } from "@/lib/visit-filter";
import {
  conversationsOf,
  endingOf,
  firstDay,
  linkSource,
  questionMatches,
  rank,
  sourceOf,
  summarise,
  trailOf,
  visitMatches,
  visitsOf,
  type PageView,
  type Question,
} from "@/lib/visit-stats";

/** PostgREST answers with at most 1,000 rows, so everything is read a page at a time. */
const PAGE = 1000;

async function all<T>(
  most: number,
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  while (rows.length < most) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

const VIEW = "path, visitor, referrer, ref_code, country, device, created_at";

const viewsSince = (supabase: DbClient, since: Date): Promise<PageView[]> =>
  all(50_000, (from, to) =>
    supabase
      .from("page_views")
      .select(VIEW)
      .gte("created_at", since.toISOString())
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to),
  );

const questionsSince = (supabase: DbClient, since: Date): Promise<Question[]> =>
  all(10_000, (from, to) =>
    supabase
      .from("chat_questions")
      .select(
        "id, conversation_id, asker, visitor, page, question, answer, outcome, over_limit, unsure, mine, referrer, ref_code, country, device, cost, asked_at",
      )
      .gte("asked_at", since.toISOString())
      .order("asked_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to),
  );

/**
 * Visits over the last `days` days (UTC). A visitor id only holds within a
 * day, so "visitors" over a range is the sum of daily uniques.
 */
export async function adminGetVisits(days = 30, client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const views = await viewsSince(supabase, firstDay(days));
  return { ...summarise(visitsOf(views), days), recent: views.slice(0, 15) };
}

export type AdminVisits = Awaited<ReturnType<typeof adminGetVisits>>;

const labelsOf = (links: { code: string; label: string }[]) =>
  new Map(links.map((link) => [linkSource(link.code), link.label]));

const VISITS_LISTED = 20;
const CONVERSATIONS_LISTED = 15;

/** One page of a list, and whether there is more after it. */
const listed = <T>(rows: T[], at: number, size: number) => ({
  rows: rows.slice((at - 1) * size, at * size),
  total: rows.length,
  more: rows.length > at * size,
});

/** The Visits page: the counts and the list, both narrowed to the filter. */
export async function adminGetTraffic(filter: VisitFilter, client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const since = firstDay(filter.days);
  const [views, asked, links] = await Promise.all([
    viewsSince(supabase, since),
    questionsSince(supabase, since),
    adminListShareLinks(supabase),
  ]);
  const labels = labelsOf(links);
  const visits = visitsOf(views, asked).filter((v) => visitMatches(v, filter, labels));
  const questions = asked.filter((q) => !q.mine && q.outcome !== "bot" && questionMatches(q, filter, labels));
  return {
    ...summarise(visits, filter.days),
    labels,
    visits: listed(visits, filter.list, VISITS_LISTED),
    questions: { asked: questions.length, unsure: questions.filter((q) => q.unsure).length },
  };
}

/** The Questions page: what was asked, with the visit it was asked on. */
export async function adminGetQuestions(filter: VisitFilter, client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const [asked, links] = await Promise.all([
    questionsSince(supabase, firstDay(filter.days)),
    adminListShareLinks(supabase),
  ]);
  const labels = labelsOf(links);
  const now = Date.now();
  const matching = asked.filter((q) => questionMatches(q, filter, labels));
  const theirs = matching.filter((q) => !q.mine);
  // What the captcha stopped is only listed with what was refused.
  const people = theirs.filter((q) => q.outcome !== "bot");
  const groups = {
    all: people,
    unsure: people.filter((q) => endingOf(q, now) === "unsure"),
    refused: theirs.filter((q) => endingOf(q, now) === "refused"),
    mine: matching.filter((q) => q.mine),
  };

  const found = new Set(groups[filter.show].map((q) => q.id));
  const page = listed(conversationsOf(asked, (q) => found.has(q.id)), filter.list, CONVERSATIONS_LISTED);

  // The pages they read before asking.
  const visitors = [...new Set(page.rows.map((c) => c.first.visitor).filter((v) => v !== null))];
  const { data: views, error } = visitors.length
    ? await supabase.from("page_views").select(VIEW).in("visitor", visitors).order("created_at").limit(PAGE)
    : { data: [], error: null };
  if (error) throw error;
  const visits = new Map(visitsOf(views).map((v) => [v.visitor, v.views]));

  const by = (key: (q: Question) => string | null) =>
    rank(people.map((q) => ({ key: key(q), visitor: q.asker })), 5);
  return {
    labels,
    counts: {
      all: groups.all.length,
      unsure: groups.unsure.length,
      refused: groups.refused.length,
      mine: groups.mine.length,
    },
    askers: new Set(people.map((q) => q.asker)).size,
    /** Turned away, by what did it. */
    refused: {
      limit: groups.refused.filter((q) => q.outcome === "limit").length,
      bot: groups.refused.filter((q) => q.outcome === "bot").length,
    },
    cost: theirs.reduce((sum, q) => sum + q.cost, 0),
    costOfMine: groups.mine.reduce((sum, q) => sum + q.cost, 0),
    sources: by(sourceOf),
    pages: by((q) => q.page),
    countries: by((q) => q.country),
    conversations: {
      ...page,
      rows: page.rows.map((c) => ({
        ...c,
        trail: c.first.visitor ? trailOf(visits.get(c.first.visitor) ?? [], c.first.asked_at) : [],
      })),
    },
  };
}

export type AdminTraffic = Awaited<ReturnType<typeof adminGetTraffic>>;
export type AdminQuestions = Awaited<ReturnType<typeof adminGetQuestions>>;

export async function adminListShareLinks(client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("share_links")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

/** "N on site" for the admin status line: distinct visitors in 5 minutes. */
export async function adminOnSiteNow(client?: DbClient): Promise<number> {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data } = await supabase
    .from("page_views")
    .select("visitor")
    .gte("created_at", new Date(Date.now() - 5 * 60 * 1000).toISOString())
    .limit(500);
  return new Set((data ?? []).map((r) => r.visitor)).size;
}
