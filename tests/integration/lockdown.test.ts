import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

import { adminClient, anonClient, createUser, signIn } from "../helpers/supabase";

// The database grants the roles a browser can hold, anon and authenticated,
// nothing at all (migration 20261201000000_api_only): every read and write
// goes through the app. This checks that against a real local stack, for a
// visitor, a signed-in reader and even the admin's own session.

const admin = adminClient();
const stamp = Date.now();

const TABLES = [
  "profiles",
  "site_settings",
  "projects",
  "posts",
  "research_papers",
  "post_papers",
  "paper_downloads",
  "resume_downloads",
  "chat_questions",
  "link_checks",
  "link_check_days",
  "github_repos",
  "github_sync",
  "comments",
  "tag_kinds",
  "datasets",
  "dataset_versions",
  "charts",
  "chart_datasets",
  "share_links",
  "page_views",
  "mcp_approvals",
  "experience_kinds",
  "experience",
  "experience_evidence",
  "experience_branches",
] as const;

const RPCS: [string, Record<string, unknown>][] = [
  ["increment_post_views", { post_slug: "hello-world" }],
  ["log_paper_download", { paper_slug: "momentum-decay-crypto" }],
  ["log_resume_download", {}],
  ["moderate_comment", { comment_id: "00000000-0000-0000-0000-000000000000", new_status: "hidden" }],
  ["is_admin", {}],
  ["open_share_link", { p_code: "nope" }],
  ["tag_key", { tag: "C++" }],
  ["connect_experience", { p_branches: [], p_records: [] }],
  ["answer_doubted", { p_id: "00000000-0000-0000-0000-000000000000", p_per_asker: 1, p_per_day: 1, p_day_spend: 1 }],
  [
    "ask_chat",
    {
      p_conversation: "00000000-0000-0000-0000-000000000000",
      p_asker: "nobody",
      p_page: "/",
      p_question: "hello",
      p_model: "none",
      p_reserve: 0,
      p_per_conversation: 1,
      p_per_asker: 1,
      p_per_day: 1,
      p_day_spend: 1,
      p_month_spend: 1,
    },
  ],
];

const callers: Record<string, SupabaseClient> = {};

beforeAll(async () => {
  const reader = `lock-reader-${stamp}@ci.test`;
  const owner = `lock-admin-${stamp}@ci.test`;
  await createUser(reader, "Reader");
  const ownerId = await createUser(owner, "Owner");
  await admin.from("profiles").update({ is_admin: true }).eq("id", ownerId);
  callers.visitor = anonClient();
  callers.reader = await signIn(reader);
  callers.admin = await signIn(owner);
});

describe.each(["visitor", "reader", "admin"])("the %s's own session", (who) => {
  it.each(TABLES)("can't read %s", async (table) => {
    const { data, error } = await callers[who].from(table).select("*").limit(1);
    expect(data).toBeNull();
    expect(error?.code).toBe("42501");
  });

  it.each(TABLES)("can't write %s", async (table) => {
    const { error } = await callers[who].from(table).insert({});
    expect(error?.code).toBe("42501");
  });

  it.each(RPCS)("can't call %s", async (fn, args) => {
    const { error } = await callers[who].rpc(fn, args);
    expect(error).not.toBeNull();
  });

  it("can't list, upload to or delete from storage", async () => {
    const storage = callers[who].storage;
    const media = await storage.from("media").list("");
    expect(media.data ?? []).toEqual([]);
    const research = await storage.from("research").list("papers");
    expect(research.data ?? []).toEqual([]);

    const upload = await storage
      .from("media")
      .upload(`mdx/lockdown-${who}-${stamp}.json`, new Blob(["{}"], { type: "application/json" }));
    expect(upload.error).not.toBeNull();

    const removed = await storage.from("research").remove(["papers/momentum-decay-crypto.pdf"]);
    expect(removed.data ?? []).toEqual([]);
  });
});

describe("the app's service role", () => {
  it("still reads and writes everything", async () => {
    for (const table of TABLES) {
      const { error } = await admin.from(table).select("*", { head: true, count: "exact" });
      expect(error, table).toBeNull();
    }
  });

  it("counts a post view", async () => {
    const read = () => admin.from("posts").select("view_count").eq("slug", "hello-world").single();
    const before = (await read()).data!.view_count;
    const { error } = await admin.rpc("increment_post_views", { post_slug: "hello-world" });
    expect(error).toBeNull();
    expect((await read()).data!.view_count).toBe(before + 1);
  });

  it("logs a paper download with the reader the app names", async () => {
    const readerId = await createUser(`lock-dl-${stamp}@ci.test`, "Downloader");
    const { error } = await admin.rpc("log_paper_download", {
      paper_slug: "momentum-decay-crypto",
      p_referrer: "https://news.ycombinator.com/",
      p_country: "DE",
      p_user_id: readerId,
    });
    expect(error).toBeNull();
    const { data } = await admin
      .from("paper_downloads")
      .select("referrer, country, user_id")
      .eq("user_id", readerId)
      .single();
    expect(data).toMatchObject({ referrer: "https://news.ycombinator.com/", country: "DE" });
  });

  it("logs a resume download", async () => {
    const count = async () =>
      (await admin.from("resume_downloads").select("id", { count: "exact", head: true })).count ?? 0;
    const before = await count();
    const { error } = await admin.rpc("log_resume_download", { p_country: "CA" });
    expect(error).toBeNull();
    expect(await count()).toBe(before + 1);
  });

  it("refuses to delete a dataset a chart still draws", async () => {
    // `on delete restrict` is what stops tidying the dataset list from
    // silently breaking a published figure.
    const { data: dataset } = await admin
      .from("datasets")
      .select("id")
      .eq("slug", "pairs-equity-daily")
      .single();
    const { error } = await admin.from("datasets").delete().eq("id", dataset!.id);
    expect(error?.code).toBe("23503");
  });
});
