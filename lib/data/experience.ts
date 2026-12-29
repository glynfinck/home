import { unstable_cache } from "next/cache";

import { safeRead } from "@/lib/data/util";
import { CACHE_TAGS } from "@/lib/data/settings";
import {
  drawnBranches,
  graphBranches,
  parseParts,
  readRecord,
  toRow,
  type BrokenLinks,
  type ExperienceRow,
} from "@/lib/experience";
import { arrange, type GraphBranch, type Placed } from "@/lib/experience-graph";
import { navItems, type NavItem } from "@/lib/nav";
import { contentDb } from "@/lib/supabase/content";
import type { DbClient } from "@/lib/supabase/server";

/** A whole record: its own fields, the pages it points at and its proof links. */
export const EXPERIENCE_COLUMNS = `
  id, slug, kind, title, summary, organisation, date, ended, parent_id, branch_id, story,
  team_size, highlights, tech_stack, topics, keywords, status, updated_at,
  project:projects(id, slug, title, status, github_url, live_url, tech_stack),
  paper:research_papers(id, slug, title, status, published_at),
  post:posts(id, slug, title, status, published_at),
  links:experience_evidence(label, url, sort_order)
` as const;

export const BRANCH_COLUMNS = "id, name, split_from, merged_into";

/** The proof links that no longer open, as the last daily check left them. */
export async function readBrokenLinks(db: DbClient): Promise<BrokenLinks> {
  const { data, error } = await db.from("link_checks").select("url").eq("broken", true);
  if (error) throw error;
  return data.map((l) => l.url);
}

/** The same for the public pages. The check expires the tag when one breaks or comes back. */
const readBroken = unstable_cache(() => readBrokenLinks(contentDb), ["broken-links"], {
  tags: [CACHE_TAGS.experience],
  revalidate: 3600,
});
export const getBrokenLinks = (): Promise<BrokenLinks> => safeRead("broken links", readBroken, []);

type PublishedExperience = {
  /** In page order, each with its place in the graph. */
  rows: Placed<ExperienceRow>[];
  /** The named branches those rows draw. */
  branches: GraphBranch[];
  /** Search words by slug. Apart from the rows, so the page doesn't carry them. */
  words: Record<string, string[]>;
};

/**
 * The published records. One that sits under a job still in draft is left out
 * by `arrange`, so it never shows without the job it belongs to. Tagged with
 * everything a row borrows from: a project's links, a paper's or post's title.
 */
const readPublished = unstable_cache(
  async (): Promise<PublishedExperience> => {
    const [records, kinds, named, broken] = await Promise.all([
      contentDb.from("experience").select(EXPERIENCE_COLUMNS).eq("status", "published"),
      contentDb.from("experience_kinds").select("slug, career, parts"),
      contentDb.from("experience_branches").select(BRANCH_COLUMNS),
      readBrokenLinks(contentDb),
    ]);
    if (records.error) throw records.error;
    if (kinds.error) throw kinds.error;
    if (named.error) throw named.error;

    const parts = kinds.data.map((kind) => ({ ...kind, parts: parseParts(kind.parts) }));
    const branches = graphBranches(named.data);
    const rows = arrange(
      records.data.map((row) => toRow(readRecord(row), parts, broken)),
      branches,
    );
    const shown = new Set(rows.map(({ rec }) => rec.slug));
    return {
      rows,
      branches: drawnBranches(rows, branches),
      words: Object.fromEntries(
        records.data
          .filter((r) => shown.has(r.slug))
          .map((r) => [r.slug, [...r.tech_stack, ...r.topics, ...r.keywords]]),
      ),
    };
  },
  ["published-experience"],
  {
    tags: [CACHE_TAGS.experience, CACHE_TAGS.projects, CACHE_TAGS.research, CACHE_TAGS.posts],
    revalidate: 3600,
  },
);

export const getPublishedExperience = (): Promise<PublishedExperience> =>
  safeRead("experience", readPublished, { rows: [], branches: [], words: {} });

/**
 * Whether the page has anything on it. Every page asks, through the navbar,
 * so this reads and is tagged with the records alone: `getPublishedExperience`
 * there would redraw the whole site each time a post is edited.
 */
const readHasExperience = unstable_cache(
  async (): Promise<boolean> => {
    const { data, error } = await contentDb
      .from("experience")
      .select("id, slug, date, parent_id, experience_kinds(career)")
      .eq("status", "published");
    if (error) throw error;
    return (
      arrange(
        data.map(({ parent_id, experience_kinds, ...r }) => ({
          ...r,
          parent: parent_id,
          career: experience_kinds.career,
        })),
      ).length > 0
    );
  },
  ["has-experience"],
  { tags: [CACHE_TAGS.experience], revalidate: 3600 },
);

export const hasExperience = (): Promise<boolean> =>
  safeRead("has-experience", readHasExperience, false);

/** The sections the site links to right now. */
export const getNavItems = async (): Promise<NavItem[]> => navItems(await hasExperience());
