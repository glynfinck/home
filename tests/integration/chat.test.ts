import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { repoCode } from "@/lib/chat/code";
import { getLibrary, libraryIndex, type Source } from "@/lib/chat/library";
import { chatLookups } from "@/lib/chat/lookups";

import { adminClient } from "../helpers/supabase";

// The visitor chat must never see anything the site doesn't show. This plants
// one of everything it shouldn't know in a real database, then looks for it in
// all the chat could ever be given: the index, every search and every page.

// Outside Next there is no cache to read through, so every read is a real one.
vi.mock("next/cache", () => ({ unstable_cache: (run: unknown) => run, unstable_noStore: () => {} }));

const admin = adminClient();
const stamp = Date.now();
const SECRET = `zanzibar${stamp}`;
const slug = (name: string) => `chat-${name}-${stamp}`;
const soon = new Date(Date.now() + 86_400_000).toISOString();
const past = new Date(Date.now() - 86_400_000).toISOString();
const made: [string, string][] = [];

async function add(table: string, row: Record<string, unknown>): Promise<string> {
  const { data, error } = await admin.from(table).insert(row).select("id").single();
  if (error) throw new Error(`${table}: ${error.message}`);
  made.unshift([table, data.id]);
  return data.id;
}

let library: Source[];
let reader = "";

beforeAll(async () => {
  for (const status of ["draft", "archived"]) {
    const s = slug(status);
    await add("projects", { slug: s, title: `${SECRET} project`, summary: SECRET, content: SECRET, status });
    await add("posts", { slug: s, title: `${SECRET} post`, excerpt: SECRET, content: SECRET, status, published_at: past });
    await add("research_papers", { slug: s, title: `${SECRET} paper`, abstract: SECRET, content: SECRET, pdf_path: `${SECRET}.pdf`, status, published_at: past });
    await add("experience", { slug: s, kind: "project", title: `${SECRET} record`, summary: SECRET, date: "2026", keywords: [SECRET], status });
  }
  // Published, but not until tomorrow.
  await add("posts", { slug: slug("soon"), title: `${SECRET} soon`, content: SECRET, status: "published", published_at: soon });
  await add("research_papers", { slug: slug("soon"), title: `${SECRET} soon`, abstract: SECRET, pdf_path: `${SECRET}.pdf`, status: "published", published_at: soon });

  // Published, under a job that isn't.
  const job = await add("experience", { slug: slug("job"), kind: "role", title: `${SECRET} job`, summary: SECRET, organisation: SECRET, date: "2025", status: "draft" });
  await add("experience", { slug: slug("under"), kind: "project", title: `${SECRET} under`, summary: SECRET, date: "2025", parent_id: job, status: "published" });

  // Published, and pointing at a post, a project and a branch that aren't.
  const post = await add("posts", { slug: slug("linked"), title: `${SECRET} linked`, content: SECRET, status: "draft" });
  const project = await add("projects", { slug: slug("linked"), title: `${SECRET} linked`, summary: SECRET, content: SECRET, status: "draft", live_url: `https://${SECRET}.test`, tech_stack: [SECRET] });
  await add("experience", { slug: slug("open"), kind: "project", title: "Open record", summary: "Anyone may read this", date: "2025", post_id: post, project_id: project, status: "published" });
  const branch = await add("experience_branches", { name: `${SECRET} branch` });
  await add("experience", { slug: slug("on-branch"), kind: "project", title: `${SECRET} on it`, summary: SECRET, date: "2024", branch_id: branch, status: "draft" });

  // A published page with something its source says and the page doesn't, and a comment under it.
  const shown = await add("posts", {
    slug: slug("shown"), title: "Shown post", content: `Everyone sees this.\n\n{/* ${SECRET} */}\n\nAnd this.`, status: "published", published_at: past,
  });
  const { data: person, error } = await admin.auth.admin.createUser({ email: `chat-${stamp}@ci.test`, email_confirm: true, user_metadata: { full_name: SECRET } });
  if (error) throw error;
  reader = person.user.id;
  await add("comments", { post_id: shown, user_id: reader, body: `${SECRET} said a reader` });

  library = await getLibrary();
}, 60_000);

afterAll(async () => {
  for (const [table, id] of made) await admin.from(table).delete().eq("id", id);
  if (reader) await admin.auth.admin.deleteUser(reader);
});

describe("what the chat can read", () => {
  it("has what is published", () => {
    const { read, search } = chatLookups(library, repoCode);
    expect(read(`experience/${slug("open")}`)?.text).toContain("Anyone may read this");
    expect(read(`blog/${slug("shown")}`)?.text).toBe("Shown post\n\nEveryone sees this.\n\nAnd this.");
    expect(search("shown post").map((f) => f.id)).toContain(`blog/${slug("shown")}`);
    for (const kind of ["record", "project", "post", "paper", "page"]) {
      expect(library.some((s) => s.kind === kind), kind).toBe(true);
    }
  });

  it("has nothing else, wherever it is planted", () => {
    expect(JSON.stringify(library)).not.toContain(SECRET);
    expect(libraryIndex(library)).not.toContain(SECRET);
  });

  it("can't be asked for a draft by its name", () => {
    const { read, search } = chatLookups(library, repoCode);
    expect(search(SECRET)).toEqual([]);
    for (const at of ["experience", "projects", "blog", "research", "admin/posts", "posts"]) {
      for (const name of ["draft", "archived", "soon", "job", "under", "linked", "on-branch"]) {
        expect(read(`${at}/${slug(name)}`), `${at}/${name}`).toBeNull();
      }
    }
  });

  it("only points at pages that are up", () => {
    const ids = new Set(library.map((s) => s.id));
    for (const { id, text } of library) {
      const [, more] = text.match(/^More on the site: (.+)$/m) ?? [];
      for (const page of more?.split(", ") ?? []) expect(ids.has(page), `${id} → ${page}`).toBe(true);
    }
  });
});
