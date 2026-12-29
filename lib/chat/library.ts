import "server-only";

import { idOf, type Catalogue } from "@/lib/chat/catalogue";
import { plainText } from "@/lib/chat/plain";
import { getBrokenLinks, getPublishedExperience } from "@/lib/data/experience";
import { getPostBySlug, getPublishedPosts } from "@/lib/data/posts";
import { getPublishedProjects } from "@/lib/data/projects";
import { getPublishedPapers } from "@/lib/data/research";
import { getProfileSettings, getSocialLinks } from "@/lib/data/settings";
import { formatWhen, type ExperienceRow } from "@/lib/experience";

/**
 * Everything the visitor chat may read: what the public pages show, as text.
 *
 * It is built from the readers those pages use (lib/data), which return
 * published rows only, and from nothing else. The admin's readers and
 * operations see drafts, so nothing under lib/chat imports them
 * (tests/unit/chat-library.test.ts), and tests/integration/chat.test.ts
 * plants drafts and looks for them in all the chat could ever be given.
 */
export type Source = {
  /** What it is asked for by: `experience/jonz`, `projects/jonz`, `about`. */
  id: string;
  kind: "record" | "project" | "post" | "paper" | "page";
  title: string;
  /** One line that says what it is. */
  line: string;
  /** The technologies in it, by the names the site uses. */
  stack: string[];
  /** What else people would call it: topics and keywords. */
  words: string[];
  /** All of it, in plain text. */
  text: string;
};

/** One page is never more than this, about 4,000 tokens. */
export const MAX_TEXT = 16_000;

const cut = (text: string) =>
  text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT).trimEnd()}\n[The rest is on the page.]` : text;

/** A page: its title, the line under it, then what it says. */
const pageText = (title: string, line: string | null, mdx: string | null) =>
  cut([[title, line].filter(Boolean).join("\n"), plainText(mdx ?? "")].filter(Boolean).join("\n\n"));

const unique = (words: string[]) => [...new Set(words.map((w) => w.trim()).filter(Boolean))];

const lines = (...rows: (string | false | 0 | null | undefined)[]) => rows.filter(Boolean).join("\n");

/** A record as text: what its row on /experience shows once it is open. */
export function recordText(row: ExperienceRow, rows: ExperienceRow[], branch?: string): string {
  const parent = rows.find((r) => r.id === row.parent);
  const under = rows.filter((r) => r.parent === row.id).map((r) => r.title);
  const proof = row.links.map((l) => l.label);
  return lines(
    `${row.title}${row.organisation ? `, ${row.organisation}` : ""}`,
    row.summary,
    `When: ${formatWhen(row.date)}${row.ended ? ` to ${formatWhen(row.ended)}` : row.career ? ", when it started" : ""}`,
    parent ? `Where: at ${parent.title}${parent.organisation ? `, ${parent.organisation}` : ""}` : !row.career && "Where: in his own time",
    branch && `Part of: ${branch}`,
    ...row.parts.map((part) =>
      [
        `${part.label}: ${part.text}`.trim(),
        ...part.changes.map((c) => `  before: ${c.before}\n  after: ${c.after}`),
      ].join("\n"),
    ),
    row.teamSize && (row.teamSize === 1 ? "Team: he did it alone" : `Team: ${row.teamSize} people, so credit the team and not only him`),
    row.highlights.length > 0 && `Numbers: ${row.highlights.map((h) => `${h.label} ${h.value}`).join("; ")}`,
    row.stack.length > 0 && `Built with: ${row.stack.join(", ")}`,
    under.length > 0 && `Done there: ${under.join("; ")}`,
    proof.length > 0
      ? `Proof: a visitor can check it (${proof.join(", ")})`
      : "Proof: Glyn's own account. Nothing outside the site backs it up",
    row.pages.length > 0 && `More on the site: ${row.pages.map((p) => idOf(p.href)).join(", ")}`,
  );
}


/** Every published record and page. Empty only when the site itself can't be read. */
export async function getLibrary(): Promise<Source[]> {
  const [experience, posts, projects, papers, profile] = await Promise.all([
    getPublishedExperience(),
    getPublishedPosts(),
    getPublishedProjects(),
    getPublishedPapers(),
    getProfileSettings(),
  ]);
  const bodies = await Promise.all(posts.map((post) => getPostBySlug(post.slug)));
  const rows = experience.rows.map(({ rec }) => rec);
  const branches = new Map(experience.branches.map((b) => [b.id, b.name]));

  const sources: Source[] = [
    ...experience.rows.map(({ rec, branch }) => ({
      id: `experience/${rec.slug}`,
      kind: "record" as const,
      title: rec.organisation ? `${rec.title}, ${rec.organisation}` : rec.title,
      line: rec.summary,
      stack: rec.stack,
      words: unique(experience.words[rec.slug] ?? []),
      text: recordText(rec, rows, branch ? branches.get(branch) : undefined),
    })),
    ...projects.map((p) => ({
      id: `projects/${p.slug}`,
      kind: "project" as const,
      title: p.title,
      line: p.summary ?? "",
      stack: p.tech_stack,
      words: unique(p.topics),
      text: pageText(p.title, p.summary, p.content),
    })),
    ...papers.map((p) => ({
      id: `research/${p.slug}`,
      kind: "paper" as const,
      title: p.title,
      line: p.abstract ?? "",
      stack: [],
      words: unique(p.topics),
      text: pageText(p.title, p.abstract, p.content),
    })),
    ...bodies.flatMap((p) =>
      p
        ? [
            {
              id: `blog/${p.slug}`,
              kind: "post" as const,
              title: p.title,
              line: p.excerpt ?? "",
              stack: p.tech_stack,
              words: unique(p.tags),
              text: pageText(p.title, p.excerpt, p.content),
            },
          ]
        : [],
    ),
  ];
  if (sources.length === 0) return [];

  const about = plainText(profile.about || profile.bio);
  return about
    ? [...sources, { id: "about", kind: "page", title: `About ${profile.name}`, line: profile.headline, stack: [], words: [], text: cut(about) }]
    : sources;
}

/** The whole library in a line each, which the chat is given before it is asked anything. */
export const libraryIndex = (library: Source[]): string =>
  library
    .map((s) => {
      const line = s.line.length > 220 ? `${s.line.slice(0, 220).trimEnd()}…` : s.line;
      const words = unique([...s.stack, ...s.words]);
      return `${s.id} | ${s.title} | ${line}${words.length > 0 ? ` | ${words.join(", ")}` : ""}`;
    })
    .join("\n");

/**
 * What the window draws its cards from, and all that its commands need: the
 * same rows and pages a visitor can open on the site. It goes to the browser
 * (app/api/chat/catalogue), so it holds nothing the site doesn't show.
 */
export async function getCatalogue(): Promise<Catalogue> {
  const [experience, broken, posts, projects, papers, profile, social] = await Promise.all([
    getPublishedExperience(),
    getBrokenLinks(),
    getPublishedPosts(),
    getPublishedProjects(),
    getPublishedPapers(),
    getProfileSettings(),
    getSocialLinks(),
  ]);
  const page = (href: string, title: string, line: string | null) => ({
    id: idOf(href),
    href,
    title,
    line: line ?? "",
    stack: [] as string[],
    links: [] as { label: string; href: string }[],
  });
  return {
    records: experience.rows.map(({ rec }) => rec),
    pages: [
      ...projects.map((p) => ({
        ...page(`/projects/${p.slug}`, p.title, p.summary),
        stack: p.tech_stack,
        links: [
          ...(p.live_url ? [{ label: "live", href: p.live_url }] : []),
          ...(p.github_url ? [{ label: "code", href: p.github_url }] : []),
        ].filter((l) => !broken.includes(l.href)),
      })),
      ...papers.map((p) => ({
        ...page(`/research/${p.slug}`, p.title, p.abstract),
        links: [{ label: "paper", href: `/research/${p.slug}` }],
      })),
      ...posts.map((p) => page(`/blog/${p.slug}`, p.title, p.excerpt)),
      page("/about", `About ${profile.name}`, profile.headline),
    ],
    contact: [
      ...(profile.email ? [{ label: "email", href: `mailto:${profile.email}` }] : []),
      ...social
        .filter((l) => /^https?:/.test(l.url))
        .map((l) => ({ label: l.label.toLowerCase(), href: l.url })),
    ],
  };
}
