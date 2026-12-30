import "server-only";

import { hidePrivate } from "@/lib/chat/hide";
import type { Source } from "@/lib/chat/library";
import { plainText } from "@/lib/chat/plain";
import { getPublicRepos, getRepoFiles, openRepoFile, type Commit, type PublicRepo } from "@/lib/data/github";
import { blobUrl } from "@/lib/github-repo";

/**
 * The chat's way into Glyn's public repositories: a README each in the library,
 * a page of the latest commits, and their files on request. Only files in the copied list can be opened, at
 * the commit the list is from (lib/github-sync.ts).
 */
export type Code = {
  files: (id: string) => Promise<string[]>;
  /** One file, and where a visitor can see it on GitHub. */
  open: (id: string, path: string) => Promise<{ text: string; href: string } | null>;
};

/** `jonzapp/Jonz` → `github/jonzapp/jonz` */
export const repoId = (fullName: string) => `github/${fullName.toLowerCase()}`;

/** A README in the library is never more than this, about 2,000 tokens. */
const MAX_README = 8_000;

const month = (at: string) => new Date(at).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** `2026-12-30 Chat: one spinner while an answer loads` */
const commitLine = ({ at, message }: Commit) => `${at.slice(0, 10)} ${hidePrivate(message)}`;

export function repoSource(repo: PublicRepo): Source {
  const readme = hidePrivate(plainText(repo.readme));
  const description = hidePrivate(repo.description);
  return {
    id: repoId(repo.full_name),
    kind: "repo",
    title: repo.full_name,
    line: description || (repo.archived ? "An old repository" : "A repository"),
    stack: repo.language ? [repo.language] : [],
    words: repo.topics,
    text: [
      `${repo.full_name}, a public repository on GitHub`,
      description,
      `Started ${month(repo.created_at)}, last changed ${month(repo.pushed_at)}${repo.archived ? ", archived since" : ""}`,
      repo.layout && `In it: ${repo.layout}`,
      repo.commits.length > 0 && `My latest commits:\n${repo.commits.slice(0, 10).map(commitLine).join("\n")}`,
      readme ? `\nIts README:\n${readme.length > MAX_README ? `${readme.slice(0, MAX_README).trimEnd()}\n[The rest is on GitHub.]` : readme}` : "It has no README.",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

/** The id of the page that answers what Glyn has been coding lately. No repository's name has just the one part. */
export const LATEST = "github/latest-commits";
export const LATEST_TITLE = "What I've been coding lately";
export const LATEST_LINE = "My latest commits in public repositories, newest first";

/** The repositories Glyn has committed to, the one with the latest commit first. */
export const lastWorkedOn = (repos: PublicRepo[]): PublicRepo[] =>
  repos.filter((r) => r.commits.length > 0).sort((a, b) => b.commits[0].at.localeCompare(a.commits[0].at));

/**
 * The latest commits of the repositories worked on last. A few from each, so a
 * busy week in one doesn't hide the others.
 */
export function latestSource(repos: PublicRepo[]): Source[] {
  const last = lastWorkedOn(repos).slice(0, 6);
  if (last.length === 0) return [];
  return [
    {
      id: LATEST,
      kind: "page",
      title: LATEST_TITLE,
      line: LATEST_LINE,
      stack: [],
      words: ["recent", "recently", "latest", "changes", "commits", "working on"],
      text: [
        `${LATEST_TITLE}: ${LATEST_LINE.toLowerCase()}. Work that isn't public isn't in it.`,
        ...last.map((r) =>
          [`${repoId(r.full_name)}${r.description ? `, ${hidePrivate(r.description)}` : ""}`, ...r.commits.slice(0, 12).map(commitLine)].join("\n"),
        ),
      ].join("\n\n"),
      shows: last.map((r) => repoId(r.full_name)),
    },
  ];
}

export const repoCode: Code = {
  files: async (id) => {
    const repo = (await getPublicRepos()).find((r) => repoId(r.full_name) === id);
    return repo ? getRepoFiles(repo.full_name) : [];
  },
  open: async (id, path) => {
    const repo = (await getPublicRepos()).find((r) => repoId(r.full_name) === id);
    const text = repo && (await openRepoFile(repo, path));
    return typeof text === "string" ? { text: hidePrivate(text), href: blobUrl(repo!.full_name, repo!.commit_sha, path) } : null;
  },
};
