import "server-only";

import { plainText } from "@/lib/chat/plain";
import { getPublishedExperience } from "@/lib/data/experience";
import { getPostBySlug, getPublishedPosts } from "@/lib/data/posts";
import { getPublishedProjects } from "@/lib/data/projects";
import { getPublishedPapers } from "@/lib/data/research";
import { getProfileSettings } from "@/lib/data/settings";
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
  /** What else people would call it: technologies, topics, keywords. */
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
    row.pages.length > 0 && `More on the site: ${row.pages.map((p) => sourceId(p.href)).join(", ")}`,
  );
}

/** `/projects/jonz` → `projects/jonz`, the id its page is read by. */
const sourceId = (href: string) => href.replace(/^\//, "");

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
      words: unique([...rec.stack, ...(experience.words[rec.slug] ?? [])]),
      text: recordText(rec, rows, branch ? branches.get(branch) : undefined),
    })),
    ...projects.map((p) => ({
      id: `projects/${p.slug}`,
      kind: "project" as const,
      title: p.title,
      line: p.summary ?? "",
      words: unique([...p.tech_stack, ...p.topics]),
      text: pageText(p.title, p.summary, p.content),
    })),
    ...papers.map((p) => ({
      id: `research/${p.slug}`,
      kind: "paper" as const,
      title: p.title,
      line: p.abstract ?? "",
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
              words: unique([...p.tags, ...p.tech_stack]),
              text: pageText(p.title, p.excerpt, p.content),
            },
          ]
        : [],
    ),
  ];
  if (sources.length === 0) return [];

  const about = plainText(profile.about || profile.bio);
  return about
    ? [...sources, { id: "about", kind: "page", title: `About ${profile.name}`, line: profile.headline, words: [], text: cut(about) }]
    : sources;
}

/** The whole library in a line each, which the chat is given before it is asked anything. */
export const libraryIndex = (library: Source[]): string =>
  library
    .map((s) => {
      const line = s.line.length > 220 ? `${s.line.slice(0, 220).trimEnd()}…` : s.line;
      return `${s.id} | ${s.title} | ${line}${s.words.length > 0 ? ` | ${s.words.join(", ")}` : ""}`;
    })
    .join("\n");
