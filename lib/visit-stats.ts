import { DIRECT, type Device, type VisitFilter } from "@/lib/visit-filter";

/**
 * Page views and questions, put together into visits and counted. Pure, so
 * the numbers on the Analytics pages can be tested without a database.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export type PageView = {
  path: string;
  visitor: string;
  referrer: string | null;
  ref_code: string | null;
  country: string | null;
  device: string | null;
  created_at: string;
};

export type Question = {
  id: string;
  conversation_id: string;
  asker: string;
  visitor: string | null;
  page: string;
  question: string;
  answer: string | null;
  outcome: string;
  over_limit: string | null;
  /** The captcha took them for a bot, and they were answered all the same. */
  doubted: boolean;
  unsure: boolean;
  mine: boolean;
  referrer: string | null;
  ref_code: string | null;
  country: string | null;
  device: string | null;
  cost: number;
  asked_at: string;
};

/** One person's day on the site. Their id changes at midnight UTC, so it can't be longer. */
export type Visit = {
  visitor: string;
  start: string;
  end: string;
  /** Oldest first. */
  views: PageView[];
  /** The sites and share links that brought them, newest first, or only `direct`. */
  sources: string[];
  country: string | null;
  device: Device | null;
  questions: Question[];
};

export type VisitDay = { date: string; visitors: number; views: number };
export type Ranked = { key: string; views: number; visitors: number };

export const linkSource = (code: string) => `/r/${code}`;

/** Where one view or question came from: a share link says more than the site it was on. */
export const sourceOf = (row: { referrer: string | null; ref_code: string | null }): string =>
  row.ref_code ? linkSource(row.ref_code) : (row.referrer ?? DIRECT);

const REGIONS = new Intl.DisplayNames(["en"], { type: "region" });
export function countryName(code: string): string {
  try {
    return REGIONS.of(code) ?? code;
  } catch {
    return code;
  }
}

export const DEVICES: Record<Device, string> = { mobile: "Phone", desktop: "Laptop" };
const isDevice = (device: string | null): device is Device => device === "mobile" || device === "desktop";

/** The visits in some page views, newest first. */
export function visitsOf(views: PageView[], questions: Question[] = []): Visit[] {
  const byVisitor = new Map<string, PageView[]>();
  for (const view of views) {
    const theirs = byVisitor.get(view.visitor);
    if (theirs) theirs.push(view);
    else byVisitor.set(view.visitor, [view]);
  }
  const asked = new Map<string, Question[]>();
  for (const q of questions) if (q.visitor) asked.set(q.visitor, [...(asked.get(q.visitor) ?? []), q]);

  return [...byVisitor.entries()]
    .map(([visitor, theirs]) => {
      theirs.sort((a, b) => a.created_at.localeCompare(b.created_at));
      const sources = theirs
        .flatMap((v) => [v.referrer, v.ref_code && linkSource(v.ref_code)])
        .filter((s): s is string => Boolean(s))
        .reverse();
      const device = theirs.at(-1)!.device;
      return {
        visitor,
        start: theirs[0].created_at,
        end: theirs.at(-1)!.created_at,
        views: theirs,
        sources: sources.length > 0 ? [...new Set(sources)] : [DIRECT],
        country: theirs.findLast((v) => v.country)?.country ?? null,
        device: isDevice(device) ? device : null,
        questions: (asked.get(visitor) ?? []).sort((a, b) => a.asked_at.localeCompare(b.asked_at)),
      };
    })
    .sort((a, b) => b.start.localeCompare(a.start));
}

/** The pages in the order they were read, a reload counted once. */
export function trailOf(views: PageView[], until?: string): string[] {
  const trail: string[] = [];
  for (const view of views) {
    if (until && view.created_at > until) break;
    if (trail.at(-1) !== view.path) trail.push(view.path);
  }
  return trail;
}

export const wordsOf = (q: string): string[] => q.toLowerCase().split(/\s+/).filter(Boolean);

function hasWords(q: string, haystack: (string | null | undefined)[]): boolean {
  const text = haystack.filter(Boolean).join("\n").toLowerCase();
  return wordsOf(q).every((word) => text.includes(word));
}

/** Everything a search looks through about where someone came from. */
const about = (sources: string[], country: string | null, device: string | null, labels: Map<string, string>) => [
  ...sources,
  ...sources.map((s) => labels.get(s)),
  country,
  country && countryName(country),
  isDevice(device) ? DEVICES[device] : null,
];

/** `labels` is what each share link is called, by `/r/<code>`. */
export function visitMatches(visit: Visit, filter: VisitFilter, labels: Map<string, string> = new Map()): boolean {
  return (
    (!filter.visitor || visit.visitor === filter.visitor) &&
    (!filter.from || visit.sources.includes(filter.from)) &&
    (!filter.page || visit.views.some((v) => v.path === filter.page)) &&
    (!filter.country || visit.country === filter.country) &&
    (!filter.device || visit.device === filter.device) &&
    (!filter.q ||
      hasWords(filter.q, [
        ...visit.views.map((v) => v.path),
        ...about(visit.sources, visit.country, visit.device, labels),
        ...visit.questions.map((q) => q.question),
      ]))
  );
}

export function questionMatches(q: Question, filter: VisitFilter, labels: Map<string, string> = new Map()): boolean {
  const sources = [q.ref_code && linkSource(q.ref_code), q.referrer].filter((s): s is string => Boolean(s));
  if (sources.length === 0) sources.push(DIRECT);
  return (
    (!filter.visitor || q.visitor === filter.visitor) &&
    (!filter.from || sources.includes(filter.from)) &&
    (!filter.page || q.page === filter.page) &&
    (!filter.country || q.country === filter.country) &&
    (!filter.device || q.device === filter.device) &&
    (!filter.q || hasWords(filter.q, [q.question, q.answer, q.page, ...about(sources, q.country, q.device, labels)]))
  );
}

/** How many people, and how many views (or questions), stand behind each key. */
export function rank(rows: { key: string | null; visitor: string; views?: number }[], limit = 8): Ranked[] {
  const map = new Map<string, { views: number; visitors: Set<string> }>();
  for (const { key, visitor, views = 1 } of rows) {
    if (!key) continue;
    const entry = map.get(key) ?? { views: 0, visitors: new Set() };
    entry.views += views;
    entry.visitors.add(visitor);
    map.set(key, entry);
  }
  return [...map.entries()]
    .map(([key, v]) => ({ key, views: v.views, visitors: v.visitors.size }))
    .sort((a, b) => b.visitors - a.visitors || b.views - a.views)
    .slice(0, limit);
}

/** The first moment of the first of `days` UTC days, today being the last. */
export function firstDay(days: number, now = new Date()): Date {
  const since = new Date(now.getTime() - (days - 1) * DAY_MS);
  since.setUTCHours(0, 0, 0, 0);
  return since;
}

/** Everything the Analytics page counts, from the visits it is narrowed to. */
export function summarise(visits: Visit[], days: number, now = new Date()) {
  const buckets = new Map<string, VisitDay>();
  const since = firstDay(days, now).getTime();
  for (let i = 0; i < days; i++) {
    const date = new Date(since + i * DAY_MS).toISOString().slice(0, 10);
    buckets.set(date, { date, visitors: 0, views: 0 });
  }
  for (const visit of visits) {
    const day = buckets.get(visit.start.slice(0, 10));
    if (!day) continue;
    day.visitors += 1;
    day.views += visit.views.length;
  }
  const series = [...buckets.values()];
  const sum = (list: VisitDay[]) => list.reduce((n, d) => n + d.visitors, 0);
  const by = (keys: (visit: Visit) => (string | null)[], limit?: number) =>
    rank(
      visits.flatMap((v) => keys(v).map((key) => ({ key, visitor: v.visitor, views: v.views.length }))),
      limit,
    );
  const isLink = (source: string) => source.startsWith("/r/");
  const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000).toISOString();

  return {
    days,
    series,
    views: visits.reduce((n, v) => n + v.views.length, 0),
    visitors: visits.length,
    today: series.at(-1)?.visitors ?? 0,
    lastWeek: sum(series.slice(-7)),
    previousWeek: sum(series.slice(-14, -7)),
    onSiteNow: visits.filter((v) => v.end > fiveMinutesAgo).length,
    mobileShare: visits.length ? visits.filter((v) => v.device === "mobile").length / visits.length : 0,
    pages: rank(visits.flatMap((v) => v.views.map((view) => ({ key: view.path, visitor: v.visitor })))),
    referrers: by((v) => v.sources.filter((s) => !isLink(s) && s !== DIRECT)),
    /** The same with those who came straight here, which is a source too. */
    sources: by((v) => v.sources.filter((s) => !isLink(s))),
    links: by((v) => v.sources.filter(isLink).map((s) => s.slice(linkSource("").length)), 50),
    countries: by((v) => [v.country]),
    devices: by((v) => [v.device]),
  };
}

/** How a question ended, in the few ways the page tells apart. */
export type Ending = "answered" | "unsure" | "refused";
export function endingOf(q: Question, now = Date.now()): Ending {
  if (q.unsure) return "unsure";
  if (q.outcome === "answered" || q.outcome === "stopped") return "answered";
  // Being answered right now. One that never came back is a failure.
  if (q.outcome === "asked" && now - new Date(q.asked_at).getTime() < 2 * 60 * 1000) return "answered";
  return "refused";
}

export type Conversation = {
  id: string;
  /** Oldest first, all of them, with whether each is what was looked for. */
  questions: (Question & { found: boolean })[];
  first: Question;
  last: Question;
};

/** Whole conversations with a question in them that `found` accepts, newest first. */
export function conversationsOf(questions: Question[], found: (q: Question) => boolean): Conversation[] {
  const byId = new Map<string, Question[]>();
  for (const q of questions) byId.set(q.conversation_id, [...(byId.get(q.conversation_id) ?? []), q]);
  return [...byId.entries()]
    .map(([id, all]) => {
      const sorted = all
        .sort((a, b) => a.asked_at.localeCompare(b.asked_at))
        .map((q) => ({ ...q, found: found(q) }));
      return { id, questions: sorted, first: sorted[0], last: sorted.at(-1)! };
    })
    .filter((c) => c.questions.some((q) => q.found))
    .sort((a, b) => b.last.asked_at.localeCompare(a.last.asked_at));
}
