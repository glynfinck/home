import { unstable_cache } from "next/cache";

import { getChatSettings, CACHE_TAGS } from "@/lib/data/settings";
import { safeRead } from "@/lib/data/util";
import { rawUrl } from "@/lib/github-repo";
import { contentDb } from "@/lib/supabase/content";
import type { Tables } from "@/types/helpers";

export type Commit = {
  at: string;
  /** Its first line. */
  message: string;
};

/** A public repository as it was last copied (lib/github-sync.ts), without the list of its files. */
export type PublicRepo = Omit<Tables<"github_repos">, "files" | "copied_at" | "commits"> & {
  /** Glyn's latest, the newest first. */
  commits: Commit[];
};

const readRepos = unstable_cache(
  async (): Promise<PublicRepo[]> => {
    const { data, error } = await contentDb
      .from("github_repos")
      .select("full_name, description, language, topics, archived, linked, created_at, pushed_at, commit_sha, readme, layout, commits")
      .order("pushed_at", { ascending: false });
    if (error) throw error;
    return data.map((repo) => ({ ...repo, commits: (repo.commits ?? []) as Commit[] }));
  },
  // What is cached under a name must have one shape, so a new shape has a new name.
  ["github-repos", "with-commits"],
  { tags: [CACHE_TAGS.github], revalidate: 3600 },
);

/** The repositories the settings let the chat read. */
export async function getPublicRepos(): Promise<PublicRepo[]> {
  const [repos, { github_accounts, github_leave_out }] = await Promise.all([
    safeRead("github repos", readRepos, []),
    getChatSettings(),
  ]);
  return repos.filter((repo) => {
    const name = repo.full_name.toLowerCase();
    return !github_leave_out.includes(name) && (repo.linked || github_accounts.includes(name.split("/")[0]));
  });
}

/** The paths in one of them that may be opened. */
export const getRepoFiles = (fullName: string): Promise<string[]> =>
  safeRead(
    `github files:${fullName}`,
    unstable_cache(
      async () => {
        const { data, error } = await contentDb.from("github_repos").select("files").eq("full_name", fullName).maybeSingle();
        if (error) throw error;
        return data?.files ?? [];
      },
      ["github-files", fullName],
      { tags: [CACHE_TAGS.github], revalidate: 3600 },
    ),
    [],
  );

/** A file as it was when the repository was copied, or null when GitHub doesn't hand it over in time. */
export async function openRepoFile(
  { full_name, commit_sha }: Pick<PublicRepo, "full_name" | "commit_sha">,
  path: string,
): Promise<string | null> {
  try {
    // A commit never changes, so neither does the answer.
    const response = await fetch(rawUrl(full_name, commit_sha, path), {
      headers: { "user-agent": "glyn.dev" },
      cache: "force-cache",
      next: { revalidate: 86_400, tags: [CACHE_TAGS.github] },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    const text = await response.text();
    return text.includes("\u0000") ? null : text;
  } catch {
    return null;
  }
}
