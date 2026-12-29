import { z } from "zod";

import {
  arrange,
  sortKey,
  type GraphBranch,
  type GraphInput,
  type Placed,
} from "@/lib/experience-graph";
import { slugify } from "@/lib/format";
import { parseHighlights, type Highlight } from "@/lib/highlights";

/**
 * Experience records: the shapes the database's JSON columns hold, and what
 * the site works out from a record (its proof, its stack, how its date
 * reads). Shared by the operations, the admin editor and the rows themselves,
 * so it is safe to import from the browser.
 */

/* -------------------------------- dates --------------------------------- */

const DATE = /^(19|20)\d{2}(-(0[1-9]|1[0-2]))?$/;

export const experienceDateSchema = z
  .string()
  .trim()
  .regex(DATE, "Write a date as a year (2026) or a year and month (2026-07)");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `2026-07` as "Jul 2026", `2026` as it is. */
export const formatWhen = (date: string) =>
  date.length === 4 ? date : `${MONTHS[Number(date.slice(5)) - 1]} ${date.slice(0, 4)}`;

/** Whether something can have ended then, taking a bare year at its widest. */
export const endsAfter = (start: string, end: string) =>
  (end.length === 4 ? `${end}-12` : end) >= (start.length === 4 ? `${start}-01` : start);

/* -------------------------------- kinds --------------------------------- */

/** One part of the story a kind asks for: a text, or a list of before-and-afters. */
export const kindPartSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "A part's key uses lowercase letters, digits and dashes")
    .describe("What a record's story refers to. Stays the same when the label is reworded"),
  label: z.string().trim().min(1, "A part needs a label").max(32),
  type: z.enum(["text", "change"]).describe("change draws a before and after, like a diff"),
});
export type KindPart = z.infer<typeof kindPartSchema>;

export const MAX_PARTS = 8;

export type ExperienceKind = {
  id: string;
  slug: string;
  name: string;
  /** Sits on the career line: jobs and degrees. */
  career: boolean;
  parts: KindPart[];
  sort_order: number;
};

/** Read a kind's parts defensively: they are JSON, so nothing else checks their shape. */
export function parseParts(value: unknown): KindPart[] {
  const parsed = z.array(kindPartSchema).safeParse(value ?? []);
  return parsed.success ? parsed.data : [];
}

/**
 * Gives every part a key: its own, the one the part with the same label
 * already has, or one made from its label. Keys stay unique in a kind.
 */
export function keyedParts(
  parts: { key?: string; label: string; type: KindPart["type"] }[],
  current: KindPart[] = [],
): KindPart[] {
  const used = new Set(parts.flatMap((p) => (p.key ? [p.key] : [])));
  return parts.map((part) => {
    if (part.key) return { ...part, key: part.key };
    const kept = current.find((c) => c.label === part.label && !used.has(c.key))?.key;
    const base = kept ?? (slugify(part.label) || "part");
    let key = base;
    for (let n = 2; used.has(key); n++) key = `${base}-${n}`;
    used.add(key);
    return { ...part, key };
  });
}

/* ------------------------------- branches ------------------------------- */

/**
 * Records that belong together over the years: the branch they broke off from
 * (null for the career line), and what they led to, which is a job or degree,
 * or a record on another branch.
 */
export type ExperienceBranch = {
  id: string;
  name: string;
  split_from: string | null;
  merged_into: string | null;
};

export const branchNameSchema = z.string().trim().min(1, "Give the branch a name").max(40);

export const graphBranches = (branches: ExperienceBranch[]): GraphBranch[] =>
  branches.map(({ id, name, split_from, merged_into }) => ({
    id,
    name,
    from: split_from,
    into: merged_into,
  }));

/**
 * The branches the placed rows draw, the one that started first first, so a
 * new one doesn't take an older one's colour. Each says where its line comes
 * from and goes to on the page: what it led to may still be a draft.
 */
export function drawnBranches(rows: Placed<unknown>[], branches: GraphBranch[]): GraphBranch[] {
  const at = (id: string) => rows.findLastIndex((row) => row.branch === id);
  const merged = new Set(rows.flatMap((row) => row.merges.map((l) => l.branch)));
  return branches
    .filter((b) => at(b.id) >= 0)
    .sort((a, b) => at(b.id) - at(a.id))
    .map((b) => ({
      ...b,
      from: rows[at(b.id)].base?.branch ?? null,
      into: merged.has(b.id) ? b.into : null,
    }));
}

/** What `connectionProblem` needs to know of a record. */
type Connected = Pick<ExperienceRecord, "id" | "title" | "kind" | "date" | "parent_id" | "branch_id">;

/** The branch each record is on, by itself or through what it sits under. */
export function branchesOf(
  records: Pick<ExperienceRecord, "id" | "parent_id" | "branch_id">[],
): Map<string, string | null> {
  const byId = new Map(records.map((r) => [r.id, r]));
  return new Map(
    records.map((r) => {
      const seen = new Set<string>();
      let at = r;
      while (!at.branch_id && at.parent_id && !seen.has(at.id)) {
        seen.add(at.id);
        at = byId.get(at.parent_id) ?? { ...at, parent_id: null };
      }
      return [r.id, at.branch_id];
    }),
  );
}

/**
 * What is wrong with how the records connect, in words, or null. The graph
 * would draw any of these somehow, by leaving a record or a merge out, so
 * they are refused before they are saved.
 */
export function connectionProblem(
  records: Connected[],
  branches: ExperienceBranch[],
  kinds: Pick<ExperienceKind, "slug" | "career">[],
): string | null {
  const byId = new Map(records.map((r) => [r.id, r]));
  const career = new Set(kinds.filter((k) => k.career).map((k) => k.slug));

  for (const r of records) {
    if (r.branch_id && !branches.some((b) => b.id === r.branch_id)) {
      return `The branch “${r.title}” is on no longer exists`;
    }
    if (r.parent_id && r.branch_id) {
      return `“${r.title}” can sit under something or be on a branch, not both`;
    }
    if (r.parent_id && !byId.has(r.parent_id)) {
      return "The record it sits under no longer exists";
    }
    const seen = new Set([r.id]);
    for (let at = r.parent_id; at; at = byId.get(at)?.parent_id ?? null) {
      if (at === r.id) {
        return r.parent_id === r.id
          ? "A record can't sit under itself"
          : `“${byId.get(r.parent_id!)!.title}” already sits under “${r.title}”, so it can't go above it`;
      }
      if (seen.has(at)) break;
      seen.add(at);
    }
  }

  const names = branches.map((b) => b.name.toLowerCase());
  const twice = branches.find((b, i) => names.indexOf(b.name.toLowerCase()) !== i);
  if (twice) return `There are two branches called “${twice.name}”`;

  const on = branchesOf(records);
  const dated = (r: Connected) => `“${r.title}” (${formatWhen(r.date)})`;
  /** A branch's first record, which is where it starts. */
  const first = (id: string) =>
    records
      .filter((r) => r.branch_id === id)
      .reduce<Connected | null>((min, r) => (min && sortKey(min.date) <= sortKey(r.date) ? min : r), null);

  // One with nothing on it is about to go, so it holds nothing back.
  const kept = branches.filter((b) => records.some((r) => r.branch_id === b.id));
  for (const branch of kept) {
    if (!branch.merged_into) continue;
    const target = byId.get(branch.merged_into);
    if (!target) return `What “${branch.name}” led to no longer exists`;
    if (on.get(target.id) === branch.id) {
      return `“${target.title}” is on “${branch.name}” itself, so it can't merge into it`;
    }
    if (target.parent_id || !(target.branch_id || career.has(target.kind))) {
      return `“${target.title}” isn't on the career line or a branch, so “${branch.name}” can't merge into it`;
    }
    const late = records.find((r) => on.get(r.id) === branch.id && sortKey(r.date) >= sortKey(target.date));
    if (late) {
      return `${dated(late)} isn't from before ${dated(target)}, so “${branch.name}” can't merge there`;
    }
  }

  for (const branch of kept) {
    if (!branch.split_from) continue;
    if (branch.split_from === branch.id) return `“${branch.name}” can't break off from itself`;
    const from = branches.find((b) => b.id === branch.split_from);
    if (!from) return `The branch “${branch.name}” broke off from no longer exists`;
    const [start, own] = [first(from.id), first(branch.id)!];
    // What broke off from one that goes is back on the career line.
    if (!start) continue;
    if (sortKey(start.date) >= sortKey(own.date)) {
      return `“${from.name}” starts with ${dated(start)}, which isn't from before ${dated(own)}, so “${branch.name}” can't break off from it`;
    }
    const end = from.merged_into ? byId.get(from.merged_into) : undefined;
    if (end && sortKey(end.date) <= sortKey(own.date)) {
      return `“${from.name}” had merged into ${dated(end)} by ${dated(own)}, so “${branch.name}” can't break off from it`;
    }
  }
  return null;
}

/* -------------------------------- story --------------------------------- */

export const storyPartSchema = z.object({
  part: z.string().trim().min(1).describe("The part's key, from the kind: 'problem'"),
  text: z.string().trim().max(1500).default(""),
  changes: z
    .array(z.object({ before: z.string().trim().max(120), after: z.string().trim().max(120) }))
    .max(5)
    .default([])
    .describe("Before-and-after pairs, for a part of type change"),
});
export type StoryPart = z.infer<typeof storyPartSchema>;

export const storySchema = z.array(storyPartSchema).max(12);

/** About how long a story can be and still read well inside a row. */
export const STORY_WORDS = 150;

export const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;
export const storyWords = (story: StoryPart[]) =>
  story.reduce((sum, part) => sum + countWords(part.text), 0);

const wholeChanges = (part: StoryPart) => part.changes.filter((c) => c.before && c.after);

export function parseStory(value: unknown): StoryPart[] {
  const parsed = storySchema.safeParse(value ?? []);
  return parsed.success ? parsed.data : [];
}

/** The story as it is stored: half-filled pairs and empty parts dropped. */
export const cleanStory = (story: StoryPart[]): StoryPart[] =>
  story
    .map((part) => ({ ...part, changes: wholeChanges(part) }))
    .filter((part) => part.text || part.changes.length > 0);

/**
 * The parts to show or fill in, in the kind's order. Anything written under a
 * part this kind doesn't have (the kind was changed, or the part removed from
 * it) follows, so changing a kind never hides words.
 */
export function storyParts(kind: Pick<ExperienceKind, "parts"> | undefined, story: StoryPart[]) {
  const parts = kind?.parts ?? [];
  const find = (key: string) =>
    story.find((s) => s.part === key) ?? { part: key, text: "", changes: [] };
  const extra = cleanStory(story).filter((s) => !parts.some((p) => p.key === s.part));
  return [
    ...parts.map((p) => ({ ...p, ...find(p.key), extra: false })),
    ...extra.map((s) => ({
      key: s.part,
      label: s.part.replaceAll("-", " "),
      type: (s.changes.length > 0 ? "change" : "text") as KindPart["type"],
      ...s,
      extra: true,
    })),
  ];
}

/* -------------------------------- proof --------------------------------- */

/** The site's own addresses. A page here adds detail, but it proves nothing. */
const OWN_HOSTS = ["glyn.dev", "www.glyn.dev"];

const urlOf = (value: string) => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

export const evidenceSchema = z.object({
  label: z.string().trim().min(1, "Say what the link is, such as code or results").max(40),
  url: z
    .string()
    .trim()
    .refine((v) => /^https?:$/.test(urlOf(v)?.protocol ?? ""), "A proof link starts with https://")
    .refine(
      (v) => !OWN_HOSTS.includes(urlOf(v)?.hostname ?? ""),
      "A page on glyn.dev isn't proof. Link the project, paper or post instead",
    ),
});
export type Evidence = z.infer<typeof evidenceSchema>;

/* ------------------------------- records -------------------------------- */

type Status = "draft" | "published" | "archived";

/** A page on the site that tells the record at length. */
export type LinkedPage = {
  id: string;
  slug: string;
  title: string;
  status: Status;
  /** Papers and posts have one: with a date to come, or none, the page isn't up yet. */
  published_at?: string | null;
};
export type LinkedProject = LinkedPage & {
  github_url: string | null;
  live_url: string | null;
  tech_stack: string[];
};

/** A record as the site and the admin read it: JSON parsed, linked pages alongside. */
export type ExperienceRecord = {
  id: string;
  slug: string;
  kind: string;
  title: string;
  summary: string;
  organisation: string | null;
  date: string;
  ended: string | null;
  parent_id: string | null;
  branch_id: string | null;
  story: StoryPart[];
  team_size: number | null;
  highlights: Highlight[];
  tech_stack: string[];
  topics: string[];
  keywords: string[];
  status: Status;
  updated_at: string;
  project: LinkedProject | null;
  paper: LinkedPage | null;
  post: LinkedPage | null;
  links: Evidence[];
};

/** A database row with its JSON columns read into the shapes above. */
export function readRecord(
  row: Omit<ExperienceRecord, "story" | "highlights" | "links"> & {
    story: unknown;
    highlights: unknown;
    links: (Evidence & { sort_order: number })[];
  },
): ExperienceRecord {
  return {
    ...row,
    story: parseStory(row.story),
    highlights: parseHighlights(row.highlights),
    links: [...row.links]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(({ label, url }) => ({ label, url })),
  };
}

/** What the editor's form and save_experience hold: a record with its links as ids. */
export type ExperienceFields = {
  title: string;
  slug: string;
  kind: string;
  summary: string;
  organisation: string;
  date: string;
  ended: string | null;
  parent_id: string | null;
  branch_id: string | null;
  story: StoryPart[];
  team_size: number | null;
  highlights: Highlight[];
  tech_stack: string[];
  topics: string[];
  keywords: string[];
  project_id: string | null;
  paper_id: string | null;
  post_id: string | null;
  links: Evidence[];
  status: Status;
};

/** What a new record starts with, before its title, kind, line and date. */
export const NEW_RECORD: Omit<ExperienceFields, "title" | "slug" | "kind" | "summary" | "date"> = {
  organisation: "",
  ended: null,
  parent_id: null,
  branch_id: null,
  story: [],
  team_size: null,
  highlights: [],
  tech_stack: [],
  topics: [],
  keywords: [],
  project_id: null,
  paper_id: null,
  post_id: null,
  links: [],
  status: "draft",
};

export const experienceFields = (r: ExperienceRecord): ExperienceFields => ({
  title: r.title,
  slug: r.slug,
  kind: r.kind,
  summary: r.summary,
  organisation: r.organisation ?? "",
  date: r.date,
  ended: r.ended,
  parent_id: r.parent_id,
  branch_id: r.branch_id,
  story: r.story,
  team_size: r.team_size,
  highlights: r.highlights,
  tech_stack: r.tech_stack,
  topics: r.topics,
  keywords: r.keywords,
  project_id: r.project?.id ?? null,
  paper_id: r.paper?.id ?? null,
  post_id: r.post?.id ?? null,
  links: r.links,
  status: r.status,
});

/** The page, if a visitor can open it: published, and not waiting for its date. */
function live<T extends LinkedPage>(page: T | null): T | null {
  if (page?.status !== "published") return null;
  const { published_at: at } = page;
  return at === undefined || (at !== null && Date.parse(at) <= Date.now()) ? page : null;
}

/** Its own stack, or the linked project's when it has none of its own. */
export const stackOf = (r: Pick<ExperienceRecord, "tech_stack" | "project">) =>
  r.tech_stack.length > 0 ? r.tech_stack : (live(r.project)?.tech_stack ?? []);

export type ProofLink = { label: string; href: string };

/** Addresses the daily check couldn't open two days running (lib/link-check.ts). */
export type BrokenLinks = readonly string[];

/**
 * What backs a record up, and where to read more.
 *
 * `links` are things anyone can open and check: the linked project's live app
 * and code, the paper, and the record's own evidence. With at least one the
 * record is checkable; with none it is Glyn's own account, and says so.
 * `pages` are pages on this site. They add detail but prove nothing.
 *
 * A project, paper or post that isn't published lends nothing: its address
 * would be a dead link, and its title isn't public yet. A `broken` link proves
 * nothing either, and is handed back apart so the admin can say so.
 */
export function proofOf(
  r: Pick<ExperienceRecord, "project" | "paper" | "post" | "links">,
  broken: BrokenLinks = [],
): {
  links: ProofLink[];
  pages: ProofLink[];
  broken: ProofLink[];
} {
  const project = live(r.project);
  const paper = live(r.paper);
  const post = live(r.post);
  const all: ProofLink[] = [
    ...(project?.live_url ? [{ label: "live", href: project.live_url }] : []),
    ...(project?.github_url ? [{ label: "code", href: project.github_url }] : []),
    ...(paper ? [{ label: "paper", href: `/research/${paper.slug}` }] : []),
    ...r.links.map(({ label, url }) => ({ label, href: url })),
  ];
  // The same address twice (typed in by hand and borrowed) is one link.
  const links = all.filter((l, i) => all.findIndex((x) => x.href === l.href) === i);
  return {
    links: links.filter((l) => !broken.includes(l.href)),
    broken: links.filter((l) => broken.includes(l.href)),
    pages: [
      ...(project ? [{ label: "project page", href: `/projects/${project.slug}` }] : []),
      ...(post ? [{ label: post.title, href: `/blog/${post.slug}` }] : []),
    ],
  };
}

/** Whether a project or research page already tells this record. */
export const hasOwnPage = (r: Pick<ExperienceRow, "links" | "pages">) =>
  [...r.links, ...r.pages].some(({ href }) => /^\/(projects|research)\//.test(href));

/** Whether a proof link leaves the site. */
export const isExternal = (href: string) => /^https?:/.test(href);

/* --------------------------------- rows --------------------------------- */

/**
 * A record as its row draws it: only what a visitor sees. Keywords stay
 * behind, and an unpublished linked page has already dropped out.
 */
export type ExperienceRow = GraphInput & {
  title: string;
  summary: string;
  organisation: string | null;
  ended: string | null;
  /** The parts with something in them, under their labels. */
  parts: { key: string; label: string; text: string; changes: StoryPart["changes"] }[];
  teamSize: number | null;
  highlights: Highlight[];
  stack: string[];
  links: ProofLink[];
  pages: ProofLink[];
};

type KindForRow = Pick<ExperienceKind, "slug" | "career" | "parts">;

export function toRow(r: ExperienceRecord, kinds: KindForRow[], broken?: BrokenLinks): ExperienceRow {
  const { links, pages } = proofOf(r, broken);
  const kind = kinds.find((k) => k.slug === r.kind);
  return {
    id: r.id,
    slug: r.slug,
    career: kind?.career ?? false,
    date: r.date,
    parent: r.parent_id,
    branch: r.branch_id,
    title: r.title,
    summary: r.summary,
    organisation: r.organisation,
    ended: r.ended,
    parts: storyParts(kind, cleanStory(r.story))
      .filter((p) => p.text || p.changes.length > 0)
      .map(({ key, label, text, changes }) => ({ key, label, text, changes })),
    teamSize: r.team_size,
    highlights: r.highlights,
    stack: stackOf(r),
    links,
    pages,
  };
}

/**
 * The admin's order: every record where the page puts it, or will once it is
 * published, then the archived ones (and anything under one), newest first,
 * which have no place in the graph.
 */
export function adminOrder(
  records: ExperienceRecord[],
  kinds: KindForRow[],
  branches: ExperienceBranch[] = [],
): (Placed<ExperienceRecord> | { rec: ExperienceRecord; lane: null })[] {
  const career = new Set(kinds.filter((k) => k.career).map((k) => k.slug));
  const placed = arrange(
    records
      .filter((r) => r.status !== "archived")
      .map((rec) => ({
        rec,
        id: rec.id,
        slug: rec.slug,
        career: career.has(rec.kind),
        date: rec.date,
        parent: rec.parent_id,
        branch: rec.branch_id,
      })),
    graphBranches(branches),
  ).map((p) => ({ ...p, rec: p.rec.rec }));
  const there = new Set(placed.map(({ rec }) => rec.id));
  const rest = records
    .filter((r) => !there.has(r.id))
    .sort((a, b) => sortKey(b.date).localeCompare(sortKey(a.date)) || a.slug.localeCompare(b.slug))
    .map((rec) => ({ rec, lane: null }));
  return [...placed, ...rest];
}

/** What keeps a published record off the page: the nearest record above it that isn't published. */
export function hiddenBy(
  r: Pick<ExperienceRecord, "id" | "parent_id">,
  records: ExperienceRecord[],
): ExperienceRecord | null {
  const byId = new Map(records.map((x) => [x.id, x]));
  const seen = new Set([r.id]);
  for (let at = r.parent_id ? byId.get(r.parent_id) : undefined; at && !seen.has(at.id); ) {
    if (at.status !== "published") return at;
    seen.add(at.id);
    at = at.parent_id ? byId.get(at.parent_id) : undefined;
  }
  return null;
}
