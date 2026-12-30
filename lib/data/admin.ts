import "server-only";

import { unstable_noStore } from "next/cache";

import { adminDb } from "@/lib/actions/guard";
import { BRANCH_COLUMNS, EXPERIENCE_COLUMNS, readBrokenLinks } from "@/lib/data/experience";
import type { DbClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/helpers";
import {
  parseParts,
  readRecord,
  type BrokenLinks,
  type ExperienceBranch,
  type ExperienceKind,
  type ExperienceRecord,
} from "@/lib/experience";
import { buildTagIconMap, resolveTagIcon, type TagIcon } from "@/lib/tag-icons";

/**
 * Admin reads — always fresh, drafts and hidden comments included. Each takes
 * the operation's client (the admin MCP passes one); an admin page leaves it
 * out and gets the service role after the admin check (adminDb).
 */

export async function adminListPosts(client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("posts")
    .select(
      "id, slug, title, status, published_at, view_count, updated_at, tags",
    )
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function adminGetPost(id: string, client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const [{ data: post, error }, { data: links, error: linksError }] =
    await Promise.all([
      supabase.from("posts").select("*").eq("id", id).maybeSingle(),
      supabase.from("post_papers").select("paper_id").eq("post_id", id),
    ]);
  if (error) throw error;
  if (linksError) throw linksError;
  return post
    ? { ...post, paperIds: (links ?? []).map((l) => l.paper_id) }
    : null;
}

export async function adminListProjects(client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("projects")
    .select(
      "id, slug, title, summary, status, featured, sort_order, updated_at, year, tech_stack, cover_image_url",
    )
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return data;
}

export async function adminGetProject(id: string, client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("projects")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function adminListTagKinds(client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("tag_kinds")
    .select("*")
    .order("name", { ascending: true });
  if (error) throw error;
  return data;
}

/** Tag columns, by table. Topics and technologies are separate kinds of tag. */
const TAG_COLUMNS = {
  stack: [
    ["projects", "tech_stack"],
    ["posts", "tech_stack"],
    ["experience", "tech_stack"],
  ],
  topics: [
    ["posts", "tags"],
    ["projects", "topics"],
    ["research_papers", "topics"],
    ["experience", "topics"],
  ],
} as const;

export type TagKind = keyof typeof TAG_COLUMNS;

async function tagsInUse(
  supabase: DbClient,
  kind: TagKind,
): Promise<string[]> {
  const perColumn = await Promise.all(
    TAG_COLUMNS[kind].map(async ([table, column]) => {
      const { data, error } = await supabase.from(table).select(column);
      if (error) throw error;
      return (data as unknown as Record<string, string[] | null>[]).flatMap(
        (row) => row[column] ?? [],
      );
    }),
  );
  return perColumn.flat();
}

export type AdminTagOption = { name: string; icon: TagIcon | null };

/**
 * Tag picker options, lowercased and sorted. Topics: every topic in use on
 * posts, projects, papers and experience. Stack: every technology in use plus
 * every kind name, with its logo from /admin/kinds.
 */
export async function adminTagOptions(kind: TagKind, client?: DbClient): Promise<AdminTagOption[]> {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const used = (await tagsInUse(supabase, kind)).map((tag) =>
    tag.toLowerCase(),
  );
  if (kind === "topics") {
    return [...new Set(used)].sort().map((name) => ({ name, icon: null }));
  }

  const { data: kinds, error } = await supabase
    .from("tag_kinds")
    .select("name, icon_url, mono, aliases");
  if (error) throw error;
  const icons = buildTagIconMap(kinds);
  const names = new Set([...used, ...kinds.map((k) => k.name.toLowerCase())]);
  return [...names].sort().map((name) => ({
    name,
    icon: resolveTagIcon(name, icons),
  }));
}

/** Technologies in use with how many posts, projects and experience records use each (lowercased). */
export async function adminStackTagCounts(client?: DbClient): Promise<Record<string, number>> {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const counts: Record<string, number> = {};
  for (const tag of await tagsInUse(supabase, "stack")) {
    const key = tag.toLowerCase();
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

/** Distinct tags in use across all content (lowercased, sorted). */
export async function adminListContentTags(client?: DbClient): Promise<string[]> {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const perKind = await Promise.all([
    tagsInUse(supabase, "stack"),
    tagsInUse(supabase, "topics"),
  ]);
  return [...new Set(perKind.flat().map((tag) => tag.toLowerCase()))].sort();
}

export async function adminListPapers(client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("research_papers")
    .select(
      "id, slug, title, abstract, status, published_at, download_count, updated_at",
    )
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function adminGetPaper(id: string, client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("research_papers")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/* ------------------------------ experience ------------------------------ */

/**
 * Every experience record in full, in no particular order: the list and the
 * editor's preview both place them with `arrange` (lib/experience-graph.ts).
 */
export async function adminListExperience(client?: DbClient): Promise<ExperienceRecord[]> {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase.from("experience").select(EXPERIENCE_COLUMNS);
  if (error) throw error;
  return data.map(readRecord);
}

/** Proof links the daily check couldn't open two days running. */
export async function adminBrokenLinks(client?: DbClient): Promise<BrokenLinks> {
  unstable_noStore();
  return readBrokenLinks(client ?? (await adminDb()));
}

/** The named branches records can be on, by name. */
export async function adminListExperienceBranches(client?: DbClient): Promise<ExperienceBranch[]> {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("experience_branches")
    .select(BRANCH_COLUMNS)
    .order("name", { ascending: true });
  if (error) throw error;
  return data;
}

/** The kinds, in order, each with how many records use it. */
export async function adminListExperienceKinds(
  client?: DbClient,
): Promise<(ExperienceKind & { uses: number })[]> {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("experience_kinds")
    .select("id, slug, name, career, parts, sort_order, experience(count)")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  return data.map(({ experience, ...kind }) => ({
    ...kind,
    parts: parseParts(kind.parts),
    uses: experience[0]?.count ?? 0,
  }));
}

/**
 * The projects, papers and posts a record can point at, with what a new
 * record can start from (its title, one line and date).
 */
export async function adminExperiencePages(client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const [projects, papers, posts] = await Promise.all([
    supabase
      .from("projects")
      .select("id, slug, title, status, summary, year, github_url, live_url, tech_stack")
      .order("sort_order", { ascending: true }),
    supabase
      .from("research_papers")
      .select("id, slug, title, status, abstract, published_at")
      .order("published_at", { ascending: false }),
    supabase
      .from("posts")
      .select("id, slug, title, status, excerpt, published_at")
      .order("published_at", { ascending: false }),
  ]);
  for (const { error } of [projects, papers, posts]) if (error) throw error;
  return { projects: projects.data!, papers: papers.data!, posts: posts.data! };
}

export type AdminExperiencePages = Awaited<ReturnType<typeof adminExperiencePages>>;

export type AdminComment = Tables<"comments"> & {
  profiles: Pick<Tables<"profiles">, "display_name" | "avatar_url"> | null;
  posts: Pick<Tables<"posts">, "slug" | "title"> | null;
};

export async function adminListComments(client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("comments")
    .select("*, profiles(display_name, avatar_url), posts(slug, title)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return data as AdminComment[];
}

export async function adminGetSettings(client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase.from("site_settings").select("*");
  if (error) throw error;
  return Object.fromEntries(data.map((row) => [row.key, row.value]));
}

/** The repositories the chat has a copy of, and how the last check went (lib/github-sync.ts). */
export async function adminGetGitHub(client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const [repos, sync] = await Promise.all([
    supabase.from("github_repos").select("full_name, description, linked, archived").order("full_name"),
    supabase.from("github_sync").select("finished_at, problem").maybeSingle(),
  ]);
  if (repos.error) throw repos.error;
  if (sync.error) throw sync.error;
  return { repos: repos.data, checked: sync.data?.finished_at ?? null, problem: sync.data?.problem ?? null };
}
export type AdminGitHub = Awaited<ReturnType<typeof adminGetGitHub>>;

export async function adminGetStats(client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());

  const [posts, papers, comments, hidden, downloads, resumeDownloads] =
    await Promise.all([
      supabase.from("posts").select("status, view_count"),
      supabase.from("research_papers").select("status, download_count"),
      supabase
        .from("comments")
        .select("status", { count: "exact", head: true }),
      supabase
        .from("comments")
        .select("status", { count: "exact", head: true })
        .eq("status", "hidden"),
      supabase
        .from("paper_downloads")
        .select("id", { count: "exact", head: true })
        .is("flag", null),
      supabase
        .from("resume_downloads")
        .select("id", { count: "exact", head: true })
        .is("flag", null),
    ]);

  const totalViews = (posts.data ?? []).reduce(
    (sum, p) => sum + (p.view_count ?? 0),
    0,
  );
  const publishedPosts = (posts.data ?? []).filter(
    (p) => p.status === "published",
  ).length;

  return {
    posts: posts.data?.length ?? 0,
    publishedPosts,
    totalViews,
    papers: papers.data?.length ?? 0,
    totalDownloads: downloads.count ?? 0,
    totalResumeDownloads: resumeDownloads.count ?? 0,
    comments: comments.count ?? 0,
    hiddenComments: hidden.count ?? 0,
  };
}

/* ------------------------------ analytics ------------------------------- */

/** One UTC day of the downloads chart. */
export type DownloadDay = { date: string; papers: number; resume: number };

export type DownloadEvent = {
  id: string;
  kind: "paper" | "resume";
  /** Paper title, or "Resume". */
  label: string;
  /** Paper slug; null for the resume. */
  slug: string | null;
  at: string;
  country: string | null;
  referrer: string | null;
  /** Display name when the downloader was signed in, else null. */
  who: string | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC calendar day, `YYYY-MM-DD`. */
function utcDay(iso: string) {
  return iso.slice(0, 10);
}

/**
 * Everything the admin dashboard plots.
 *
 * Downloads are bucketed by UTC day in JS rather than SQL: the window is
 * bounded to `days`, so this reads at most a few hundred rows and avoids a
 * materialised view that would need its own migration to reshape.
 *
 * `paper_downloads.user_id` references `auth.users`, not `profiles`, so
 * PostgREST can't embed the display name — the names are fetched in a second
 * pass keyed on the ids actually present.
 */
export async function adminGetAnalytics(days = 30, client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());

  const since = new Date(Date.now() - (days - 1) * DAY_MS);
  since.setUTCHours(0, 0, 0, 0);
  const sinceIso = since.toISOString();

  // People only: rows flagged as bots, bursts or the owner are counted
  // separately so the page can say how many were left out.
  const [papers, resume, allPapers, posts, botPapers, botResume] =
    await Promise.all([
      supabase
        .from("paper_downloads")
        .select(
          "id, downloaded_at, country, referrer, user_id, research_papers(slug, title)",
        )
        .gte("downloaded_at", sinceIso)
        .is("flag", null)
        .order("downloaded_at", { ascending: false }),
      supabase
        .from("resume_downloads")
        .select("id, downloaded_at, country, referrer, user_id")
        .gte("downloaded_at", sinceIso)
        .is("flag", null)
        .order("downloaded_at", { ascending: false }),
      // Published only: an unpublished draft can't have been downloaded, so it
      // would only ever pad the list with zeroes.
      supabase
        .from("research_papers")
        .select("slug, title, download_count")
        .eq("status", "published")
        .order("download_count", { ascending: false })
        .limit(5),
      supabase
        .from("posts")
        .select("slug, title, view_count, status")
        .eq("status", "published")
        .order("view_count", { ascending: false })
        .limit(5),
      supabase
        .from("paper_downloads")
        .select("id", { count: "exact", head: true })
        .gte("downloaded_at", sinceIso)
        .not("flag", "is", null),
      supabase
        .from("resume_downloads")
        .select("id", { count: "exact", head: true })
        .gte("downloaded_at", sinceIso)
        .not("flag", "is", null),
    ]);

  if (papers.error) throw papers.error;
  if (resume.error) throw resume.error;
  if (allPapers.error) throw allPapers.error;
  if (posts.error) throw posts.error;

  // Resolve display names for the (few) downloads that were signed in.
  const userIds = [
    ...new Set(
      [...papers.data, ...resume.data]
        .map((row) => row.user_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const names = new Map<string, string | null>();
  if (userIds.length > 0) {
    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("id, display_name")
      .in("id", userIds);
    if (error) throw error;
    for (const profile of profiles ?? []) {
      names.set(profile.id, profile.display_name);
    }
  }

  const events: DownloadEvent[] = [
    ...papers.data.map((row) => ({
      id: `paper-${row.id}`,
      kind: "paper" as const,
      label: row.research_papers?.title ?? "Unknown paper",
      slug: row.research_papers?.slug ?? null,
      at: row.downloaded_at,
      country: row.country,
      referrer: row.referrer,
      who: row.user_id ? (names.get(row.user_id) ?? null) : null,
    })),
    ...resume.data.map((row) => ({
      id: `resume-${row.id}`,
      kind: "resume" as const,
      label: "Resume",
      slug: null,
      at: row.downloaded_at,
      country: row.country,
      referrer: row.referrer,
      who: row.user_id ? (names.get(row.user_id) ?? null) : null,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  // Zero-filled so quiet days are visible as gaps rather than collapsed out.
  const buckets = new Map<string, DownloadDay>();
  for (let i = 0; i < days; i++) {
    const date = new Date(since.getTime() + i * DAY_MS)
      .toISOString()
      .slice(0, 10);
    buckets.set(date, { date, papers: 0, resume: 0 });
  }
  for (const event of events) {
    const bucket = buckets.get(utcDay(event.at));
    if (bucket) bucket[event.kind === "paper" ? "papers" : "resume"] += 1;
  }

  // Country mix across both download kinds, busiest first.
  const countries = new Map<string, number>();
  for (const event of events) {
    const key = event.country ?? "Unknown";
    countries.set(key, (countries.get(key) ?? 0) + 1);
  }

  return {
    days,
    series: [...buckets.values()],
    events,
    recentPaperDownloads: papers.data.length,
    recentResumeDownloads: resume.data.length,
    /** Downloads in the window tagged as bots, bursts or the owner. */
    botDownloads: (botPapers.count ?? 0) + (botResume.count ?? 0),
    topPapers: allPapers.data,
    topPosts: posts.data,
    topCountries: [...countries.entries()]
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
  };
}

/* ------------------------------ datasets -------------------------------- */

export async function adminListDatasets(client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("datasets")
    // The embed is disambiguated by constraint name: `datasets` and
    // `dataset_versions` reference each other (versions point at their
    // dataset, the dataset points at its current version), so without the
    // hint PostgREST resolves the wrong direction and returns one row.
    .select(
      "id, slug, name, status, updated_at, current_version_id, dataset_versions!dataset_versions_dataset_id_fkey(id, version, row_count)",
    )
    .order("updated_at", { ascending: false });
  if (error) throw error;

  // Row and column counts come from the current version, not the newest one:
  // a rollback must be reflected in the list.
  return data.map((dataset) => {
    const current = dataset.dataset_versions.find(
      (version) => version.id === dataset.current_version_id,
    );
    return {
      ...dataset,
      versionCount: dataset.dataset_versions.length,
      currentVersion: current?.version ?? null,
      rowCount: current?.row_count ?? 0,
    };
  });
}

export async function adminGetDataset(id: string, client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());

  const [{ data: dataset, error }, { data: versions, error: versionsError }] =
    await Promise.all([
      supabase.from("datasets").select("*").eq("id", id).maybeSingle(),
      supabase
        .from("dataset_versions")
        .select(
          "id, version, row_count, checksum, source_name, note, created_at",
        )
        .eq("dataset_id", id)
        .order("version", { ascending: false }),
    ]);
  if (error) throw error;
  if (versionsError) throw versionsError;
  if (!dataset) return null;

  // Only the served version's payload is fetched; the history list carries
  // metadata alone so opening the page never pulls every past payload.
  const currentVersion = dataset.current_version_id
    ? await supabase
        .from("dataset_versions")
        .select("id, version, columns, data")
        .eq("id", dataset.current_version_id)
        .maybeSingle()
    : null;
  if (currentVersion?.error) throw currentVersion.error;

  return {
    ...dataset,
    versions: versions ?? [],
    current: currentVersion?.data ?? null,
  };
}

/** Charts that would break if this dataset were deleted or re-imported. */
export async function adminDatasetUsage(id: string, client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("chart_datasets")
    .select("charts(id, slug, title, status)")
    .eq("dataset_id", id);
  if (error) throw error;
  return (data ?? []).flatMap((row) => (row.charts ? [row.charts] : []));
}

/* ------------------------------- charts --------------------------------- */

export async function adminListCharts(client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("charts")
    .select("id, slug, title, status, interactive, updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function adminGetChart(id: string, client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("charts")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Slug, name and column list for every dataset, for the chart editor's pickers. */
export async function adminDatasetOptions(client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const { data, error } = await supabase
    .from("datasets")
    .select(
      "slug, name, current_version_id, dataset_versions!dataset_versions_dataset_id_fkey(id, columns)",
    )
    .order("name", { ascending: true });
  if (error) throw error;

  return data.map((dataset) => ({
    slug: dataset.slug,
    name: dataset.name,
    columns:
      dataset.dataset_versions.find(
        (version) => version.id === dataset.current_version_id,
      )?.columns ?? [],
  }));
}

/**
 * Counts for the admin sidebar tree. Head-only queries, so this costs a round
 * trip per table but no rows. "New" comments are the last seven days'.
 */
export async function adminNavCounts(client?: DbClient) {
  unstable_noStore();
  const supabase = client ?? (await adminDb());
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const count = (
    table:
      | "posts"
      | "projects"
      | "research_papers"
      | "experience"
      | "datasets"
      | "charts"
      | "tag_kinds"
      | "share_links",
  ) => supabase.from(table).select("id", { count: "exact", head: true });
  const [
    posts,
    projects,
    research,
    experience,
    datasets,
    charts,
    kinds,
    newComments,
    links,
  ] = await Promise.all([
    count("posts"),
    count("projects"),
    count("research_papers"),
    count("experience"),
    count("datasets"),
    count("charts"),
    count("tag_kinds"),
    supabase
      .from("comments")
      .select("id", { count: "exact", head: true })
      .gte("created_at", weekAgo),
    count("share_links"),
  ]);
  return {
    posts: posts.count ?? 0,
    projects: projects.count ?? 0,
    research: research.count ?? 0,
    experience: experience.count ?? 0,
    datasets: datasets.count ?? 0,
    charts: charts.count ?? 0,
    kinds: kinds.count ?? 0,
    newComments: newComments.count ?? 0,
    links: links.count ?? 0,
  };
}

export type AdminNavCounts = Awaited<ReturnType<typeof adminNavCounts>>;
