import "server-only";

import { unstable_noStore } from "next/cache";

import { adminDb } from "@/lib/actions/guard";
import type { DbClient } from "@/lib/supabase/server";

const DAY_MS = 24 * 60 * 60 * 1000;

export type VisitDay = { date: string; visitors: number; views: number };
export type Ranked = { key: string; views: number; visitors: number };

function rank(rows: { key: string | null; visitor: string }[], limit = 8): Ranked[] {
  const map = new Map<string, { views: number; visitors: Set<string> }>();
  for (const row of rows) {
    if (!row.key) continue;
    const entry = map.get(row.key) ?? { views: 0, visitors: new Set() };
    entry.views += 1;
    entry.visitors.add(row.visitor);
    map.set(row.key, entry);
  }
  return [...map.entries()]
    .map(([key, v]) => ({ key, views: v.views, visitors: v.visitors.size }))
    .sort((a, b) => b.visitors - a.visitors || b.views - a.views)
    .slice(0, limit);
}

/**
 * Everything the Analytics page draws, from page_views over the last `days`
 * days (UTC). A visitor id only holds within a day, so "visitors" over a
 * range is the sum of daily uniques.
 */
export async function adminGetVisits(days = 30, client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const since = new Date(Date.now() - (days - 1) * DAY_MS);
  since.setUTCHours(0, 0, 0, 0);

  // Paged: PostgREST caps a response at 1,000 rows.
  const rows: {
    path: string;
    visitor: string;
    referrer: string | null;
    ref_code: string | null;
    country: string | null;
    device: string | null;
    created_at: string;
  }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("page_views")
      .select("path, visitor, referrer, ref_code, country, device, created_at")
      .gte("created_at", since.toISOString())
      .order("created_at", { ascending: false })
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000 || rows.length >= 50_000) break;
  }

  const buckets = new Map<string, { views: number; visitors: Set<string> }>();
  for (let i = 0; i < days; i++) {
    buckets.set(new Date(since.getTime() + i * DAY_MS).toISOString().slice(0, 10), {
      views: 0,
      visitors: new Set(),
    });
  }
  for (const row of rows) {
    const bucket = buckets.get(row.created_at.slice(0, 10));
    if (!bucket) continue;
    bucket.views += 1;
    bucket.visitors.add(row.visitor);
  }
  const series: VisitDay[] = [...buckets.entries()].map(([date, b]) => ({
    date,
    views: b.views,
    visitors: b.visitors.size,
  }));

  const sum = (list: VisitDay[]) => list.reduce((n, d) => n + d.visitors, 0);
  const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
  const mobile = rows.filter((r) => r.device === "mobile").length;

  return {
    days,
    series,
    views: rows.length,
    visitors: sum(series),
    today: series.at(-1)?.visitors ?? 0,
    lastWeek: sum(series.slice(-7)),
    previousWeek: sum(series.slice(-14, -7)),
    onSiteNow: new Set(
      rows.filter((r) => new Date(r.created_at).getTime() > fiveMinutesAgo).map((r) => r.visitor),
    ).size,
    mobileShare: rows.length ? mobile / rows.length : 0,
    pages: rank(rows.map((r) => ({ key: r.path, visitor: r.visitor }))),
    referrers: rank(rows.map((r) => ({ key: r.referrer, visitor: r.visitor }))),
    countries: rank(rows.map((r) => ({ key: r.country, visitor: r.visitor })), 6),
    links: rank(rows.map((r) => ({ key: r.ref_code, visitor: r.visitor })), 50),
    recent: rows.slice(0, 15),
  };
}

export type AdminVisits = Awaited<ReturnType<typeof adminGetVisits>>;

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
