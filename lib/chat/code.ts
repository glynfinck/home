import "server-only";

import { hidePrivate } from "@/lib/chat/hide";
import type { Source } from "@/lib/chat/library";
import { plainText } from "@/lib/chat/plain";
import { getPublicRepos, getRepoFiles, openRepoFile, type PublicRepo } from "@/lib/data/github";
import { blobUrl } from "@/lib/github-repo";

/**
 * The chat's way into Glyn's public repositories: a README each in the library,
 * and their files on request. Only files in the copied list can be opened, at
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
      readme ? `\nIts README:\n${readme.length > MAX_README ? `${readme.slice(0, MAX_README).trimEnd()}\n[The rest is on GitHub.]` : readme}` : "It has no README.",
    ]
      .filter(Boolean)
      .join("\n"),
  };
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
