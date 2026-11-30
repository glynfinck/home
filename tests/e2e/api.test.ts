import { beforeAll, describe, expect, it } from "vitest";

import { adminClient, createUser, sessionCookie } from "../helpers/supabase";

// The site's own routes that replaced the browser's direct database calls
// (migration 20261201000000_api_only), over real HTTP.
const BASE = "http://localhost:3000";
const admin = adminClient();
const stamp = Date.now();

let readerId: string;
let readerCookie: string;
let postId: string;
let hiddenId: string;

beforeAll(async () => {
  const email = `api-reader-${stamp}@ci.test`;
  readerId = await createUser(email, "API Reader");
  readerCookie = await sessionCookie(email);
  const { data: post } = await admin.from("posts").select("id").eq("slug", "hello-world").single();
  postId = post!.id;
  const { data: hidden } = await admin
    .from("comments")
    .insert({ post_id: postId, user_id: readerId, body: `hidden ${stamp}`, status: "hidden" })
    .select("id")
    .single();
  hiddenId = hidden!.id;
});

const comments = async (cookie?: string) => {
  const res = await fetch(`${BASE}/api/comments/${postId}`, { headers: cookie ? { cookie } : {} });
  expect(res.status).toBe(200);
  const body = (await res.json()) as {
    threads: { comment: { id: string }; replies: { id: string }[] }[];
    userId: string | null;
  };
  return { ids: body.threads.flatMap((t) => [t.comment.id, ...t.replies.map((r) => r.id)]), userId: body.userId };
};

describe("/api/comments", () => {
  it("shows a visitor the visible thread only", async () => {
    const { ids, userId } = await comments();
    expect(userId).toBeNull();
    expect(ids).not.toContain(hiddenId);
  });

  it("shows a reader their own hidden comment, and who they are", async () => {
    const { ids, userId } = await comments(readerCookie);
    expect(userId).toBe(readerId);
    expect(ids).toContain(hiddenId);
  });

  it("404s something that isn't a post id", async () => {
    expect((await fetch(`${BASE}/api/comments/not-an-id`)).status).toBe(404);
  });
});

describe("/api/views", () => {
  it("counts a read of a published post", async () => {
    const read = async () =>
      (await admin.from("posts").select("view_count").eq("slug", "hello-world").single()).data!.view_count;
    const before = await read();
    const res = await fetch(`${BASE}/api/views/hello-world`, {
      method: "POST",
      headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0" },
    });
    expect(res.status).toBe(204);
    for (let i = 0; i < 20 && (await read()) === before; i++) await new Promise((r) => setTimeout(r, 100));
    expect(await read()).toBe(before + 1);
  });

  it("doesn't count a draft", async () => {
    const read = async () =>
      (await admin.from("posts").select("view_count").eq("slug", "draft-example").single()).data!.view_count;
    const before = await read();
    await fetch(`${BASE}/api/views/draft-example`, {
      method: "POST",
      headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0" },
    });
    await new Promise((r) => setTimeout(r, 500));
    expect(await read()).toBe(before);
  });
});
