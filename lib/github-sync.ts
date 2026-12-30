import "server-only";

import { z } from "zod";

import type { Commit } from "@/lib/data/github";
import { rawUrl, repoOf } from "@/lib/github-repo";
import { proofLinks } from "@/lib/link-check";
import { readChatSettings } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Keeps a copy of what the visitor chat reads of GitHub: for every public
 * repository of the accounts in the settings, its README, the list of its
 * files and the latest commits from those accounts. Repositories the
 * published pages link to come along too.
 *
 * GitHub is asked without signing in. It then names public repositories only,
 * so there is no private one to leak, whatever the settings say. The price is
 * 60 requests an hour. A check takes one for each account and two for each
 * repository that changed, and when they run out it goes on an hour later.
 */

/** Asks for an address. The tests hand in their own. */
export type Get = (url: string) => Promise<Response>;

const ask: Get = (url) =>
  fetch(url, {
    headers: { accept: "application/vnd.github+json", "user-agent": "glyn.dev" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

const API = "https://api.github.com";
const NAME = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;

const repoSchema = z.object({
  full_name: z.string().regex(NAME),
  private: z.boolean(),
  fork: z.boolean(),
  archived: z.boolean().default(false),
  disabled: z.boolean().default(false),
  /** In kilobytes. Nothing has been pushed to one that is empty. */
  size: z.number(),
  description: z.string().nullable(),
  language: z.string().nullable(),
  topics: z.array(z.string()).default([]),
  default_branch: z.string(),
  created_at: z.string(),
  pushed_at: z.string().nullable(),
});
type Repo = z.infer<typeof repoSchema>;

const treeSchema = z.object({
  /** Asked for by branch, this is the commit it is at. */
  sha: z.string().regex(/^[0-9a-f]{40}$/),
  tree: z.array(z.object({ path: z.string(), type: z.string(), mode: z.string(), size: z.number().optional() })),
});
type TreeEntry = z.infer<typeof treeSchema>["tree"][number];

const commitSchema = z.object({
  commit: z.object({ message: z.string(), author: z.object({ date: z.string() }).nullable() }),
  /** The account it was written from, when GitHub knows. */
  author: z.object({ login: z.string().optional() }).nullable(),
  parents: z.array(z.unknown()),
});

/** GitHub won't answer more questions this hour. */
class Limited extends Error {}

/** What GitHub answers, or null when it says there is nothing there. */
async function read<S extends z.ZodType>(get: Get, path: string, schema: S): Promise<z.output<S> | null> {
  const response = await get(`${API}${path}`);
  const { status, headers } = response;
  const spent = headers.get("x-ratelimit-remaining") === "0" || headers.has("retry-after");
  if (status === 429 || (status === 403 && spent)) throw new Limited();
  // Gone, empty, or taken down. Anything else unusual is no reason to think so.
  if ([404, 409, 451].includes(status)) return null;
  if (!response.ok) throw new Error(`GitHub answered ${status} to ${path}`);
  return schema.parse(await response.json());
}

/** An account's own repositories, or null when there is no such account. */
async function reposOf(get: Get, account: string): Promise<Repo[] | null> {
  const all: Repo[] = [];
  for (let page = 1; page <= 5; page++) {
    const some = await read(get, `/users/${account}/repos?per_page=100&type=owner&sort=pushed&page=${page}`, z.array(repoSchema));
    if (!some) return page === 1 ? null : all;
    all.push(...some);
    if (some.length < 100) break;
  }
  return all;
}

const isPublic = (repo: Repo) => !repo.private && !repo.disabled && repo.size > 0 && repo.pushed_at !== null;

/* ------------------------------ which files ------------------------------ */

const TEXT =
  /\.(?:[cm]?[jt]sx?|py|rb|go|rs|java|kts?|swift|cs|c|cc|cpp|cxx|hh?|hpp|m|mm|php|scala|clj|exs?|erl|hs|ml|lua|dart|r|jl|q|k|sql|sh|bash|zsh|fish|ps1|bat|html?|s?css|less|vue|svelte|astro|mdx?|rst|txt|ya?ml|toml|ini|cfg|json|xml|graphql|proto|prisma|tf|gradle|cmake|launch|urdf|xacro|msg|srv|ino|tex|glsl|vert|frag|shader)$/i;
const NAMED = /(?:^|\/)(?:dockerfile|makefile|cmakelists\.txt|procfile|gemfile|rakefile|jenkinsfile|readme|license)$/i;
/** Written by a tool, or somebody else's. */
const MADE =
  /(?:^|\/)(?:node_modules|bower_components|vendor|third_party|dist|build|out|target|coverage|__pycache__|site-packages|venv|\.venv|\.next|\.git|\.idea|\.vscode|pods)\/|\.min\.|\.(?:bundle|generated|pb)\.|(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|composer\.lock|npm-shrinkwrap\.json)$/i;
/** Shouldn't be in a public repository. The chat won't be what points one out. */
const SECRET = /(?:^|\/)(?:\.env[^/]*|\.npmrc|\.netrc|\.htpasswd|id_[a-z0-9]+|secrets?(?:[_.-][^/]*)?\.[a-z0-9]+|[^/]*(?:credential|secret|password|private[-_]?key|service[-_]?account)[^/]*\.(?:json|ya?ml|txt|ini|cfg|toml|xml))$/i;

const MAX_SIZE = 200_000;
/** Data, more often than not. */
const MAX_JSON = 30_000;
const MAX_FILES = 4_000;

/** The files worth opening: text a person wrote, the ones nearest the top first. */
export function readableFiles(tree: TreeEntry[]): string[] {
  const depth = (path: string) => path.split("/").length;
  return tree
    .filter(({ path, type, mode, size = 0 }) => {
      // A link (mode 120000) holds a path and not text.
      if (type !== "blob" || mode === "120000" || size === 0) return false;
      if (size > (/\.(?:json|xml|txt)$/i.test(path) ? MAX_JSON : MAX_SIZE)) return false;
      return (TEXT.test(path) || NAMED.test(path)) && !MADE.test(path) && !SECRET.test(path);
    })
    .map(({ path }) => path)
    .sort((a, b) => depth(a) - depth(b) || a.localeCompare(b))
    .slice(0, MAX_FILES);
}

/** `app (120 files), lib (64 files), package.json` */
export function layoutOf(files: string[]): string {
  const folders = new Map<string, number>();
  const top: string[] = [];
  for (const path of files) {
    const [first, ...rest] = path.split("/");
    if (rest.length === 0) top.push(first);
    else folders.set(first, (folders.get(first) ?? 0) + 1);
  }
  const counted = [...folders]
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => `${name} (${n} ${n === 1 ? "file" : "files"})`);
  return [...counted.slice(0, 25), ...top.slice(0, 15)].join(", ");
}

/* ----------------------------- which commits ----------------------------- */

const MAX_COMMITS = 20;
const MAX_MESSAGE = 200;

/** Those written from one of the accounts, without the ones that only merge, as what each says it did. */
export function commitsBy(accounts: string[], commits: z.infer<typeof commitSchema>[]): Commit[] {
  return commits
    .filter((c) => c.parents.length < 2 && accounts.includes(c.author?.login?.toLowerCase() ?? ""))
    .flatMap(({ commit: { message, author } }) => {
      const said = message.replaceAll("\u0000", "").trim().split("\n")[0].replace(/\s*\(#\d+\)$/, "").slice(0, MAX_MESSAGE).trim();
      return said && author ? [{ at: new Date(author.date).toISOString(), message: said }] : [];
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, MAX_COMMITS);
}

/* -------------------------------- the copy ------------------------------- */

/** As much of a README as the chat could use, and more than most have. */
const MAX_README = 16_000;

async function copyOf(get: Get, repo: Repo, accounts: string[]) {
  const found = await read(
    get,
    `/repos/${repo.full_name}/git/trees/${encodeURIComponent(repo.default_branch)}?recursive=1`,
    treeSchema,
  );
  if (!found) return null;
  const files = readableFiles(found.tree);
  const readme = found.tree.find((f) => f.type === "blob" && /^readme(?:\.(?:mdx?|markdown|rst|txt))?$/i.test(f.path));
  let text = "";
  if (readme) {
    const response = await get(rawUrl(repo.full_name, found.sha, readme.path));
    if (response.status === 429) throw new Limited();
    if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${repo.full_name}'s README`);
    // Postgres keeps no text with a zero in it.
    text = (await response.text()).replaceAll("\u0000", "").slice(0, MAX_README);
  }
  const commits = await read(get, `/repos/${repo.full_name}/commits?sha=${found.sha}&per_page=100`, z.array(commitSchema));
  return { commit_sha: found.sha, readme: text, layout: layoutOf(files), files, commits: commitsBy(accounts, commits ?? []) };
}

/* -------------------------------- the check ------------------------------- */

const HOUR = 60 * 60_000;
/** Well inside what the route is given (app/api/check-github). */
const LONGEST = 90_000;

const plural = (n: number) => `${n} ${n === 1 ? "repository" : "repositories"}`;

export type Synced = {
  /** The repositories kept now. */
  repos: string[];
  copied: number;
  removed: number;
  /** What went wrong, for the settings page. What was kept before is still there. */
  problem: string | null;
};

/**
 * Brings the copy up to date, or does nothing (null) when that was started
 * less than `every` ago. Only one caller gets to start it.
 */
export async function syncGitHub({ every = HOUR - 5 * 60_000, get = ask }: { every?: number; get?: Get } = {}): Promise<Synced | null> {
  const db = createAdminClient();
  const started = Date.now();
  const claim = await db
    .from("github_sync")
    .update({ started_at: new Date(started).toISOString() })
    .eq("id", true)
    .lte("started_at", new Date(started - every).toISOString())
    .select("id");
  if (claim.error) throw claim.error;
  if (claim.data.length === 0) return null;

  const [settings, kept, waiting, links] = await Promise.all([
    db.from("site_settings").select("value").eq("key", "chat").maybeSingle(),
    db.from("github_repos").select("full_name, description, language, topics, archived, linked, pushed_at"),
    db.from("github_repos").select("full_name").is("commits", null),
    proofLinks(),
  ]);
  if (settings.error) throw settings.error;
  if (kept.error) throw kept.error;
  if (waiting.error) throw waiting.error;
  const accounts = readChatSettings(settings.data?.value).github_accounts;

  let problem: string | null = null;
  const explain = (error: unknown): string => {
    if (error instanceof Limited) return "GitHub answers no more questions this hour. The next check goes on from there.";
    console.error("github", error instanceof Error ? error.message : error);
    return "Something at GitHub couldn't be read. The next check tries again.";
  };

  // Which there are.
  const found = new Map<string, Repo & { linked: boolean }>();
  /** The accounts whose lists were read to the end. */
  const listed = new Set<string>();
  let whole = false;
  try {
    for (const account of accounts) {
      const repos = await reposOf(get, account);
      if (!repos) problem = `GitHub has no account called ${account}.`;
      for (const repo of repos ?? []) {
        if (isPublic(repo) && !repo.fork) found.set(repo.full_name.toLowerCase(), { ...repo, linked: false });
      }
      listed.add(account);
    }
    for (const name of new Set(links.flatMap((url) => repoOf(url) ?? []))) {
      if (found.has(name.toLowerCase())) continue;
      const repo = await read(get, `/repos/${name}`, repoSchema);
      if (repo && isPublic(repo)) found.set(repo.full_name.toLowerCase(), { ...repo, linked: true });
    }
    whole = true;
  } catch (error) {
    problem = explain(error);
  }

  // Deleted, made private, or no longer asked for. One that is missing from a list that wasn't read may still be there.
  const gone = kept.data
    .filter((k) => !found.has(k.full_name.toLowerCase()))
    .filter((k) => whole || (!k.linked && listed.has(k.full_name.split("/")[0].toLowerCase())))
    .map((k) => k.full_name);
  if (gone.length > 0) {
    const { error } = await db.from("github_repos").delete().in("full_name", gone);
    if (error) throw error;
  }

  // What changed, the newest first.
  const facts = (repo: Repo & { linked: boolean }) => ({
    full_name: repo.full_name,
    description: repo.description ?? "",
    language: repo.language,
    topics: repo.topics,
    archived: repo.archived,
    linked: repo.linked,
    pushed_at: new Date(repo.pushed_at!).toISOString(),
  });
  const incomplete = new Set(waiting.data.map((k) => k.full_name));
  const before = new Set(
    kept.data
      .filter((k) => !incomplete.has(k.full_name))
      .map((k) => JSON.stringify({ ...k, pushed_at: new Date(k.pushed_at).toISOString() }, KEYS)),
  );
  const changed = [...found.values()]
    .filter((repo) => !before.has(JSON.stringify(facts(repo), KEYS)))
    .sort((a, b) => Date.parse(b.pushed_at!) - Date.parse(a.pushed_at!));

  let copied = 0;
  let left = changed.length;
  for (const repo of changed) {
    if (Date.now() - started > LONGEST) break;
    try {
      const copy = await copyOf(get, repo, accounts);
      if (copy) {
        const { error } = await db.from("github_repos").upsert({
          ...facts(repo),
          ...copy,
          created_at: repo.created_at,
          copied_at: new Date().toISOString(),
        });
        if (error) throw error;
        copied += 1;
      }
      left -= 1;
    } catch (error) {
      problem = explain(error);
      if (error instanceof Limited) break;
      // One that can't be copied is no reason to miss the rest.
    }
  }
  if (left > 0) problem = `${problem ?? "There was more to copy than one check has time for."} ${plural(left)} left to copy.`;

  const [now, done] = await Promise.all([
    db.from("github_repos").select("full_name").order("full_name"),
    db.from("github_sync").update({ finished_at: new Date().toISOString(), problem }).eq("id", true),
  ]);
  if (now.error) throw now.error;
  if (done.error) throw done.error;
  return { repos: now.data.map((r) => r.full_name), copied, removed: gone.length, problem };
}

/** In one order, so two of them can be compared. */
const KEYS = ["full_name", "description", "language", "topics", "archived", "linked", "pushed_at"];
