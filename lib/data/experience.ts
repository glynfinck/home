import { unstable_cache } from "next/cache";

import { safeRead } from "@/lib/data/util";
import { CACHE_TAGS } from "@/lib/data/settings";
import { parseParts, readRecord, toRow, type ExperienceRow } from "@/lib/experience";
import { arrange, type Placed } from "@/lib/experience-graph";
import { navItems, type NavItem } from "@/lib/nav";
import { contentDb } from "@/lib/supabase/content";

/** A whole record: its own fields, the pages it points at and its proof links. */
export const EXPERIENCE_COLUMNS = `
  id, slug, kind, title, summary, organisation, date, ended, parent_id, story,
  team_size, highlights, tech_stack, topics, keywords, status, updated_at,
  project:projects(id, slug, title, status, github_url, live_url, tech_stack),
  paper:research_papers(id, slug, title, status, published_at),
  post:posts(id, slug, title, status, published_at),
  links:experience_evidence(label, url, sort_order)
` as const;

type PublishedExperience = {
  /** In page order, each with its place in the graph. */
  rows: Placed<ExperienceRow>[];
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
    const [records, kinds] = await Promise.all([
      contentDb.from("experience").select(EXPERIENCE_COLUMNS).eq("status", "published"),
      contentDb.from("experience_kinds").select("slug, career, parts"),
    ]);
    if (records.error) throw records.error;
    if (kinds.error) throw kinds.error;

    const parts = kinds.data.map((kind) => ({ ...kind, parts: parseParts(kind.parts) }));
    const rows = arrange(records.data.map((row) => toRow(readRecord(row), parts)));
    const shown = new Set(rows.map(({ rec }) => rec.slug));
    return {
      rows,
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
  safeRead("experience", readPublished, { rows: [], words: {} });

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
