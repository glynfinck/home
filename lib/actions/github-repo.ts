"use server";

import { requireAdmin } from "@/lib/actions/guard";
import { fetchRepo, type RepoFill as Fill } from "@/lib/github-repo";

export type RepoFill = Fill;

/** The new-project form's "Fill from GitHub" (lib/github-repo.ts; read_github_repo over MCP). */
export async function fetchGithubRepo(
  input: string,
): Promise<{ ok: true; repo: RepoFill } | { ok: false; error: string }> {
  try {
    await requireAdmin();
  } catch {
    return { ok: false, error: "Not authorized" };
  }
  return fetchRepo(input);
}
