import "server-only";

import { z } from "zod";

export type RepoFill = {
  title: string;
  slug: string;
  summary: string;
  github_url: string;
  live_url: string;
  topics: string[];
  languages: string[];
  year: number | null;
};

const repoSchema = z.object({
  name: z.string(),
  html_url: z.string(),
  description: z.string().nullable(),
  homepage: z.string().nullable().optional(),
  topics: z.array(z.string()).optional(),
  created_at: z.string().optional(),
});

/* ------------------------------- addresses ------------------------------- */

const inPath = (path: string) => path.split("/").map(encodeURIComponent).join("/");

/** `https://github.com/owner/name/…` → `owner/name`. */
export const repoOf = (url: string): string | null => {
  const [, name] = url.match(/^https?:\/\/(?:www\.)?github\.com\/([\w-]+\/[\w.-]+)/) ?? [];
  return name?.replace(/\.git$/, "") ?? null;
};

/** What has gone into it, newest first, as GitHub shows it. */
export const commitsUrl = (fullName: string) => `https://github.com/${fullName}/commits`;

/** A file as it was at a commit, as text. This address isn't part of the 60 requests an hour. */
export const rawUrl = (fullName: string, commit: string, path: string) =>
  `https://raw.githubusercontent.com/${fullName}/${commit}/${inPath(path)}`;

/** The same file as GitHub shows it. */
export const blobUrl = (fullName: string, commit: string, path: string) =>
  `https://github.com/${fullName}/blob/${commit}/${inPath(path)}`;

/** "owner/repo", "github.com/owner/repo" or a full URL, to "owner/repo". */
function repoPath(input: string): string | null {
  const match = input
    .trim()
    .replace(/\.git$/, "")
    .match(/(?:github\.com[/:])?([\w.-]+)\/([\w.-]+)\/?$/);
  return match ? `${match[1]}/${match[2]}` : null;
}

/**
 * Reads a public GitHub repository so a new project can start from it:
 * name, description, homepage, topics, languages and the year it began.
 * Public API, no token: 60 requests an hour is plenty for an admin.
 */
export async function fetchRepo(
  input: string,
): Promise<{ ok: true; repo: RepoFill } | { ok: false; error: string }> {
  const path = repoPath(input);
  if (!path) return { ok: false, error: "Use owner/repo or a github.com link" };

  const headers = {
    accept: "application/vnd.github+json",
    "user-agent": "glyn.dev-admin",
  };
  try {
    const [repoRes, langRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${path}`, { headers, cache: "no-store" }),
      fetch(`https://api.github.com/repos/${path}/languages`, { headers, cache: "no-store" }),
    ]);
    if (repoRes.status === 404) return { ok: false, error: "No public repository by that name" };
    if (!repoRes.ok) return { ok: false, error: `GitHub answered ${repoRes.status}` };
    const repo = repoSchema.parse(await repoRes.json());
    const languages = langRes.ok
      ? Object.entries((await langRes.json()) as Record<string, number>)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([name]) => name)
      : [];
    const title = repo.name
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      ok: true,
      repo: {
        title,
        slug: repo.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
        summary: repo.description ?? "",
        github_url: repo.html_url,
        live_url: repo.homepage ?? "",
        topics: repo.topics ?? [],
        languages,
        year: repo.created_at ? new Date(repo.created_at).getFullYear() : null,
      },
    };
  } catch {
    return { ok: false, error: "Couldn't reach GitHub" };
  }
}
