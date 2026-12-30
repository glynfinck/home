import { type ExperienceRow, type ProofLink } from "@/lib/experience";
import { sortKey } from "@/lib/experience-graph";

/**
 * What the chat's window knows without asking the AI: every published record
 * and page, and how to reach Glyn. Cards are drawn from it and the commands
 * run on it, so both keep working when the AI has reached its limit. Safe to
 * import from the browser.
 */
export type SitePage = {
  id: string;
  href: string;
  title: string;
  line: string;
  stack: string[];
  /** What anyone can open and check. */
  links: ProofLink[];
};

export type Catalogue = {
  records: ExperienceRow[];
  pages: SitePage[];
  /** Public repositories on GitHub. Beside the pages and not among them: what was made is counted from those. */
  repos: SitePage[];
  contact: ProofLink[];
};

/** `/projects/jonz` → `projects/jonz`, the id the chat knows a page by. */
export const idOf = (href: string) => href.replace(/^\//, "");

export const recordId = (row: Pick<ExperienceRow, "slug">) => `experience/${row.slug}`;

export const findRecord = (c: Catalogue, id: string) => c.records.find((r) => recordId(r) === id);
export const findPage = (c: Catalogue, id: string) => [...c.pages, ...(c.repos ?? [])].find((p) => p.id === id);

/** Pages no record tells the story of, so a list of both says each thing once. */
function pagesOnTheirOwn(c: Catalogue): SitePage[] {
  const told = new Set(c.records.flatMap((r) => [...r.pages, ...r.links].map((l) => idOf(l.href))));
  return c.pages.filter((p) => !told.has(p.id));
}

export type Checkable = { id: string; title: string; links: ProofLink[] };

/** Everything a visitor can check for themselves, or those of the given ids that they can. */
export function proofIn(c: Catalogue, ids: string[] = []): Checkable[] {
  const pages = ids.length > 0 ? c.pages : pagesOnTheirOwn(c);
  return [...c.records.map((r) => ({ id: recordId(r), title: r.title, links: r.links })), ...pages]
    .filter((x) => x.links.length > 0 && (ids.length === 0 || ids.includes(x.id)))
    .map(({ id, title, links }) => ({ id, title, links }));
}

export type Use = Checkable & { date: string | null };

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Where a technology was used, newest first. The site counts this, not the model. */
export function usesOf(c: Catalogue, name: string): Use[] {
  const has = ({ stack }: { stack: string[] }) => stack.some((s) => sameName(s, name));
  return [
    ...newestFirst(c.records.filter(has)).map((r) => ({ id: recordId(r), title: r.title, links: r.links, date: r.date })),
    ...pagesOnTheirOwn(c)
      .filter(has)
      .map((p) => ({ id: p.id, title: p.title, links: p.links, date: null })),
  ];
}

/** Every technology, the most used first. */
export function technologies(c: Catalogue): { name: string; count: number }[] {
  const names = new Map<string, string>();
  for (const s of [...c.records, ...pagesOnTheirOwn(c)].flatMap((x) => x.stack)) {
    if (!names.has(s.toLowerCase())) names.set(s.toLowerCase(), s);
  }
  return [...names.values()]
    .map((name) => ({ name, count: usesOf(c, name).length }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export const newestFirst = <T extends { date: string }>(rows: T[]): T[] =>
  [...rows].sort((a, b) => sortKey(b.date).localeCompare(sortKey(a.date)));

export const career = (c: Catalogue): ExperienceRow[] => newestFirst(c.records.filter((r) => r.career));
