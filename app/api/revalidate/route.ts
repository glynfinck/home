import { revalidatePath, revalidateTag } from "next/cache";
import { after, NextResponse } from "next/server";

import { ALL_CACHE_TAGS, CACHE_TAGS } from "@/lib/data/settings";
import { sweepExternalImages } from "@/lib/external-images-copy";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Cache revalidation webhook.
 *
 * Primary revalidation happens inline in admin server actions; this endpoint
 * is the backup path so edits made directly in Supabase Studio also go live.
 * The `notify_site_revalidate` database trigger (migration
 * 20261129190000_revalidate_on_change) calls it after every write to a
 * content table, sending `{ table }`. A body with no table (or an unknown
 * one) refreshes everything.
 *
 * Accepts `REVALIDATE_SECRET` or `REVALIDATE_DB_SECRET`, so the database can
 * hold its own secret without rotating the one scripts already use.
 *
 * After answering, it also looks the changed table over for images that load
 * from another site and copies them into Media (`sweepExternalImages`). The
 * admin does that on save; this catches edits made anywhere else. Writing
 * the copies fires the trigger once more, and that pass finds nothing.
 */

function authorized(secret: string | null): boolean {
  if (!secret) return false;
  return [process.env.REVALIDATE_SECRET, process.env.REVALIDATE_DB_SECRET].some(
    (expected) => !!expected && secret === expected,
  );
}

// Tables whose rows can hold images
const IMAGE_TABLES = new Set([
  "posts",
  "projects",
  "research_papers",
  "tag_kinds",
  "site_settings",
]);

const TABLE_TAGS: Record<string, string[]> = {
  site_settings: [CACHE_TAGS.settings],
  projects: [CACHE_TAGS.projects],
  posts: [CACHE_TAGS.posts],
  research_papers: [CACHE_TAGS.research],
  post_papers: [CACHE_TAGS.posts, CACHE_TAGS.research],
  tag_kinds: [CACHE_TAGS.tagKinds],
  // A dataset edit changes what every chart drawing it renders, so both
  // families are swept; the per-slug tags below narrow the common case.
  datasets: [CACHE_TAGS.datasets, CACHE_TAGS.charts],
  dataset_versions: [CACHE_TAGS.datasets, CACHE_TAGS.charts],
  charts: [CACHE_TAGS.charts],
  chart_datasets: [CACHE_TAGS.charts],
};

export async function POST(request: Request) {
  const secret = request.headers.get("x-revalidate-secret");
  if (!authorized(secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    table?: string;
    record?: { slug?: string };
    old_record?: { slug?: string };
  };

  const known = !!body.table && body.table in TABLE_TAGS;
  const tags = new Set<string>(known ? TABLE_TAGS[body.table!] : ALL_CACHE_TAGS);

  // Per-slug tags so a single post/paper edit doesn't refetch whole lists
  for (const slug of [body.record?.slug, body.old_record?.slug]) {
    if (!slug) continue;
    if (body.table === "posts") tags.add(CACHE_TAGS.post(slug));
    if (body.table === "research_papers") tags.add(CACHE_TAGS.paper(slug));
    if (body.table === "projects") tags.add(CACHE_TAGS.project(slug));
    if (body.table === "charts") tags.add(CACHE_TAGS.chart(slug));
    if (body.table === "datasets") tags.add(CACHE_TAGS.dataset(slug));
  }

  // { expire: 0 } = immediate hard expiry — the very next request refetches.
  // ("max" would be stale-while-revalidate: one request behind.)
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
  // A full refresh also drops every rendered page, not only the data under it
  if (!known) revalidatePath("/", "layout");

  if (!known || IMAGE_TABLES.has(body.table!)) {
    after(async () => {
      if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
      const results = await sweepExternalImages(
        createAdminClient(),
        known ? body.table : undefined,
      );
      for (const result of results) {
        if ("error" in result) {
          console.error(`[images] ${result.table} ${result.id}: ${result.error}`);
        } else {
          console.info(
            `[images] ${result.table} ${result.id}: copied ${result.copied.length} into Media`,
          );
        }
      }
    });
  }

  return NextResponse.json({ revalidated: [...tags] });
}
