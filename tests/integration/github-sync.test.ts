import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { LATEST } from "@/lib/chat/code";
import { getCatalogue, getLibrary } from "@/lib/chat/library";
import { syncGitHub, type Get } from "@/lib/github-sync";

import { adminClient } from "../helpers/supabase";

// The hourly check of GitHub against the database, with a made-up GitHub: only
// public repositories are ever copied, and a bad hour there loses nothing here.

vi.mock("next/cache", () => ({ unstable_cache: (run: unknown) => run, unstable_noStore: () => {} }));

const db = adminClient();
const SLUG = "github-sync-test";
const OWNER = "someone";
const commit = (n: number) => String(n).repeat(40).slice(0, 40);

type Fake = { private?: boolean; fork?: boolean; disabled?: boolean; archived?: boolean; size?: number; pushed_at?: string; description?: string; files?: Record<string, string>; commits?: [login: string, message: string, at: string][] };

/** GitHub, holding what it is given, and answering `spare` questions before it says that's enough. */
function github(repos: Record<string, Fake>, { spare = 60, broken = [] as string[], accounts = [OWNER] } = {}) {
  const asked: string[] = [];
  const answer = (body: unknown, status = 200, headers = {}) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers });
  const about = (name: string) => {
    const { files, ...over } = repos[name];
    return {
      full_name: name, private: false, fork: false, disabled: false, archived: false, size: files ? 10 : 0, description: null,
      language: "TypeScript", topics: ["chores"], default_branch: "main", created_at: "2020-01-01T00:00:00Z", pushed_at: "2026-01-01T00:00:00Z", ...over,
    };
  };
  const get: Get = async (address) => {
    asked.push(address);
    const { host, pathname } = new URL(address);
    const parts = pathname.split("/").slice(1).map(decodeURIComponent);
    if (broken.some((b) => address.includes(b))) return answer({ message: "Server Error" }, 500);
    if (host === "raw.githubusercontent.com") {
      const text = repos[`${parts[0]}/${parts[1]}`]?.files?.[parts.slice(3).join("/")];
      return text === undefined ? answer("404: Not Found", 404) : answer(text);
    }
    const name = `${parts[1]}/${parts[2]}`;
    // The seed's own records link to some that aren't here. They don't count.
    if (parts[0] === "repos" && !repos[name]) return answer({ message: "Not Found" }, 404);
    if (spare-- <= 0) return answer({ message: "API rate limit exceeded" }, 403, { "x-ratelimit-remaining": "0" });
    if (parts[0] === "users") {
      // Even if GitHub listed a private one, it must not get through.
      return accounts.includes(parts[1]) ? answer(Object.keys(repos).filter((n) => n.startsWith(`${parts[1]}/`)).map(about)) : answer({}, 404);
    }
    if (parts[3] === "commits") {
      return answer((repos[name].commits ?? []).map(([login, message, date]) => ({ sha: commit(2), commit: { message, author: { date } }, author: { login }, parents: [{}] })));
    }
    if (parts[3] !== "git") return answer(about(name));
    const files = Object.entries(repos[name].files ?? {});
    return answer({ sha: commit(1), tree: files.map(([path, text]) => ({ path, type: "blob", mode: "100644", size: text.length })) });
  };
  return { get, asked };
}

const chores = { files: { "README.md": "# Chores\n\nDeals them out.", "lib/deal.ts": "deal();", ".env": "KEY=1" }, description: "Shares chores out" };
const run = (fake: ReturnType<typeof github>) => syncGitHub({ every: 0, get: fake.get });
const kept = async () => (await db.from("github_repos").select("*").order("full_name")).data!;
const sync = async () => (await db.from("github_sync").select("*").single()).data!;
const settings = async (chat: Record<string, unknown>) => void (await db.from("site_settings").upsert({ key: "chat", value: chat }));

let before: unknown;
beforeAll(async () => {
  before = (await db.from("site_settings").select("value").eq("key", "chat").maybeSingle()).data?.value;
});
beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await db.from("github_repos").delete().neq("full_name", "");
  await db.from("github_sync").update({ started_at: new Date(0).toISOString(), finished_at: null, problem: null }).eq("id", true);
  await settings({ github_accounts: [OWNER] });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await db.from("experience").delete().like("slug", `${SLUG}%`);
});
afterAll(async () => {
  await db.from("github_repos").delete().neq("full_name", "");
  if (before) await settings(before as Record<string, unknown>);
  else await db.from("site_settings").delete().eq("key", "chat");
});

/** A record whose proof is a repository. */
const record = async (status: string, url: string) => {
  const kind = (await db.from("experience_kinds").select("slug").eq("career", false).limit(1).single()).data!.slug;
  const slug = `${SLUG}-${status}`;
  const { data, error } = await db.from("experience").insert({ slug, title: slug, summary: slug, kind, date: "2020", status }).select("id").single();
  if (error) throw error;
  await db.from("experience_evidence").insert({ experience_id: data.id, label: "code", url, sort_order: 0 });
};

describe("the hourly check of GitHub", () => {
  it("copies a public repository's README and file list, and not what looks like a secret", async () => {
    expect(await run(github({ [`${OWNER}/Chores`]: chores }))).toEqual({ repos: [`${OWNER}/Chores`], copied: 1, removed: 0, problem: null });
    expect((await kept())[0]).toMatchObject({
      description: "Shares chores out", commit_sha: commit(1), readme: "# Chores\n\nDeals them out.",
      files: ["README.md", "lib/deal.ts"], layout: "lib (1 file), README.md", linked: false,
    });
    expect(await sync()).toMatchObject({ problem: null, finished_at: expect.any(String) });
  });

  it("never copies one that is private, even if GitHub named it", async () => {
    const { repos } = (await run(github({
      [`${OWNER}/open`]: chores,
      [`${OWNER}/hidden`]: { ...chores, private: true },
      [`${OWNER}/forked`]: { ...chores, fork: true },
      [`${OWNER}/stopped`]: { ...chores, disabled: true },
      [`${OWNER}/empty`]: {},
    })))!;
    expect(repos).toEqual([`${OWNER}/open`]);
  });

  it("asks without signing in", async () => {
    const asked: Headers[] = [];
    const through = globalThis.fetch;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!String(input).startsWith("https://api.github.com/")) return through(input, init);
      asked.push(new Headers(init?.headers));
      return new Response("[]");
    });
    await syncGitHub({ every: 0 }).finally(() => vi.unstubAllGlobals());
    expect(asked.length).toBeGreaterThan(0);
    for (const headers of asked) expect(headers.has("authorization")).toBe(false);
  });

  it("runs once an hour, however many ask at the same moment", async () => {
    const fake = github({ [`${OWNER}/chores`]: chores });
    const runs = await Promise.all(Array.from({ length: 5 }, () => syncGitHub({ get: fake.get })));
    expect(runs.filter(Boolean)).toHaveLength(1);
    expect(await syncGitHub({ get: fake.get })).toBeNull();
  });

  it("asks about a repository again only once something changed", async () => {
    await run(github({ [`${OWNER}/chores`]: chores }));
    const same = github({ [`${OWNER}/chores`]: chores });
    expect(await run(same)).toMatchObject({ copied: 0, problem: null });
    expect(same.asked.filter((url) => url.includes(OWNER))).toHaveLength(1);
    expect(await run(github({ [`${OWNER}/chores`]: { ...chores, pushed_at: "2026-02-01T00:00:00Z" } }))).toMatchObject({ copied: 1 });
    expect(await run(github({ [`${OWNER}/chores`]: { ...chores, pushed_at: "2026-02-01T00:00:00Z", archived: true } }))).toMatchObject({ copied: 1 });
  });

  it("copies one again that was copied before its commits were", async () => {
    const one = { [`${OWNER}/chores`]: { ...chores, commits: [[OWNER, "Deal them fairly (#3)", "2026-01-01T00:00:00Z"], ["them", "Theirs", "2026-01-02T00:00:00Z"]] as Fake["commits"] } };
    await run(github(one));
    await db.from("github_repos").update({ commits: null }).neq("full_name", "");
    expect(await run(github(one))).toMatchObject({ copied: 1 });
    expect((await kept())[0].commits).toEqual([{ at: "2026-01-01T00:00:00.000Z", message: "Deal them fairly" }]);
    expect(await run(github(one))).toMatchObject({ copied: 0 });
  });

  it("forgets one that was deleted or made private", async () => {
    await run(github({ [`${OWNER}/chores`]: chores, [`${OWNER}/robot`]: chores }));
    expect(await run(github({ [`${OWNER}/chores`]: { ...chores, private: true } }))).toMatchObject({ repos: [], removed: 2 });
    expect(await kept()).toEqual([]);
  });

  it("loses nothing when GitHub refuses or fails, and says so", async () => {
    await run(github({ [`${OWNER}/chores`]: chores }));
    expect(await run(github({}, { spare: 0 }))).toMatchObject({ repos: [`${OWNER}/chores`], removed: 0, problem: expect.stringContaining("no more questions this hour") });
    expect(await run(github({}, { broken: ["/users/"] }))).toMatchObject({ repos: [`${OWNER}/chores`], removed: 0, problem: expect.stringContaining("couldn't be read") });
    expect((await sync()).problem).toContain("couldn't be read");
  });

  it("goes on an hour later from where the limit stopped it, the newest first", async () => {
    const three = { [`${OWNER}/a`]: chores, [`${OWNER}/b`]: { ...chores, pushed_at: "2026-03-01T00:00:00Z" }, [`${OWNER}/c`]: chores };
    const first = await run(github(three, { spare: 3 }));
    expect(first).toMatchObject({ repos: [`${OWNER}/b`], problem: expect.stringContaining("2 repositories left") });
    expect(await run(github(three))).toMatchObject({ copied: 2, problem: null });
  });

  it("isn't stopped by one that can't be copied", async () => {
    const result = await run(github({ [`${OWNER}/bad`]: { ...chores, pushed_at: "2026-03-01T00:00:00Z" }, [`${OWNER}/good`]: chores }, { broken: [`${OWNER}/bad/`] }));
    expect(result).toMatchObject({ repos: [`${OWNER}/good`], problem: expect.stringContaining("1 repository left") });
  });

  it("brings along what a published record links to, and not what a draft does", async () => {
    await record("published", "https://github.com/team/robot");
    await record("draft", "https://github.com/team/secret-plan");
    const fake = github({ "team/robot": { ...chores, fork: true }, "team/secret-plan": chores });
    expect(await run(fake)).toMatchObject({ repos: ["team/robot"] });
    expect(fake.asked.join()).not.toContain("secret-plan");
    expect((await kept())[0].linked).toBe(true);
  });

  it("says when there is no such account", async () => {
    await settings({ github_accounts: ["nobody-here"] });
    expect(await run(github({}))).toMatchObject({ repos: [], problem: "GitHub has no account called nobody-here." });
  });
});

describe("what the chat then reads", () => {
  const ids = async () => (await getLibrary()).filter((s) => s.kind === "repo").map((s) => s.id);

  it("has each README, but for the ones switched off and accounts taken away", async () => {
    await run(github({ [`${OWNER}/Chores`]: chores, [`${OWNER}/old-course`]: chores }));
    expect((await ids()).sort()).toEqual([`github/${OWNER}/chores`, `github/${OWNER}/old-course`]);
    const readme = (await getLibrary()).find((s) => s.id === `github/${OWNER}/chores`)!;
    expect(readme.text).toContain("Deals them out.");
    expect(readme.text).toContain("In it: lib (1 file), README.md");

    await settings({ github_accounts: [OWNER], github_leave_out: [`${OWNER}/old-course`] });
    expect(await ids()).toEqual([`github/${OWNER}/chores`]);
    await settings({ github_accounts: ["someone-else"] });
    expect(await ids()).toEqual([]);
  });

  it("has a page of the latest commits, without the repositories switched off", async () => {
    const at = (month: string, text: string): Fake => ({ ...chores, commits: [[OWNER, text, `2026-${month}-01T00:00:00Z`]] });
    await run(github({ [`${OWNER}/Chores`]: at("03", "Deal them fairly"), [`${OWNER}/robot`]: at("05", "Pick up bottles"), [`${OWNER}/old-course`]: at("06", "Exercise 4") }));
    await settings({ github_accounts: [OWNER], github_leave_out: [`${OWNER}/old-course`] });
    const library = await getLibrary();
    const latest = library.find((s) => s.id === LATEST)!;
    expect(latest.text).toMatch(/robot.*\n2026-05-01 Pick up bottles\n\n.*chores.*\n2026-03-01 Deal them fairly$/);
    expect(latest.text).not.toContain("Exercise");
    // What the window can draw is all a card may name.
    const { repos } = await getCatalogue();
    expect(repos.map((r) => r.id)).toEqual(library.filter((s) => s.id.startsWith("github/")).map((s) => s.id));
    expect(repos[0].href).toBe(`https://github.com/${OWNER}/robot/commits`);
  });

  it("is led from a record to its code", async () => {
    await record("published", `https://github.com/${OWNER}/Chores`);
    await run(github({ [`${OWNER}/Chores`]: chores }));
    const text = (await getLibrary()).find((s) => s.id === `experience/${SLUG}-published`)!.text;
    expect(text).toContain(`Its code: github/${OWNER}/chores`);
    expect(text).not.toContain("https://");
  });
});
