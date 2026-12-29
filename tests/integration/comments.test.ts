import { beforeAll, describe, expect, it } from "vitest";

import { addComment, editComment, listPostComments, softDeleteComment } from "@/lib/comments";
import type { DbClient } from "@/lib/supabase/server";

import { adminClient, createUser } from "../helpers/supabase";

// The comment rules in lib/comments.ts, against the real database. They used
// to be RLS policies; now the app runs them with the service role, so each
// one says whose row it may touch.

const db = adminClient() as unknown as DbClient;
const stamp = Date.now();

let alice: string;
let bob: string;
let publishedPostId: string;
let draftPostId: string;

/** The newest comment `user` left on the published post. */
async function latest(user: string) {
  const { data } = await db
    .from("comments")
    .select("id, body, status, deleted_at")
    .eq("user_id", user)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  return data!;
}

beforeAll(async () => {
  alice = await createUser(`alice-${stamp}@ci.test`, "Alice");
  bob = await createUser(`bob-${stamp}@ci.test`, "Bob");
  const { data: posts } = await db
    .from("posts")
    .select("id, slug")
    .in("slug", ["hello-world", "draft-example"]);
  publishedPostId = posts!.find((p) => p.slug === "hello-world")!.id;
  draftPostId = posts!.find((p) => p.slug === "draft-example")!.id;
});

describe("adding", () => {
  it("lets a reader comment on a published post", async () => {
    expect(await addComment(db, alice, { postId: publishedPostId, body: "  great  " })).toEqual({ ok: true });
    expect((await latest(alice)).body).toBe("great");
  });

  it("refuses a draft post", async () => {
    const result = await addComment(db, alice, { postId: draftPostId, body: "sneaky" });
    expect(result.ok).toBe(false);
  });

  it("refuses an empty or overlong body", async () => {
    expect((await addComment(db, alice, { postId: publishedPostId, body: "   " })).ok).toBe(false);
    expect((await addComment(db, alice, { postId: publishedPostId, body: "x".repeat(4001) })).ok).toBe(false);
  });

  it("allows one level of replies, no deeper", async () => {
    const parent = await latest(alice);
    expect(await addComment(db, bob, { postId: publishedPostId, parentId: parent.id, body: "agreed" })).toEqual({
      ok: true,
    });
    const reply = await latest(bob);
    const deeper = await addComment(db, alice, { postId: publishedPostId, parentId: reply.id, body: "too deep" });
    expect(deeper.ok).toBe(false);
  });

  it("refuses a reply on another post's comment", async () => {
    const parent = await latest(alice);
    const { data: other } = await db.from("posts").select("id").eq("slug", "momentum-signal-decay").single();
    const result = await addComment(db, bob, { postId: other!.id, parentId: parent.id, body: "elsewhere" });
    expect(result.ok).toBe(false);
  });
});

describe("editing and deleting", () => {
  it("won't edit someone else's comment", async () => {
    const mine = await latest(alice);
    expect((await editComment(db, bob, mine.id, "defaced")).ok).toBe(false);
    expect((await latest(alice)).body).toBe("great");
  });

  it("edits your own", async () => {
    const mine = await latest(alice);
    expect(await editComment(db, alice, mine.id, "edited")).toEqual({ ok: true });
    expect((await latest(alice)).body).toBe("edited");
  });

  it("won't delete someone else's comment, and soft-deletes your own", async () => {
    const reply = await latest(bob);
    expect((await softDeleteComment(db, alice, reply.id)).ok).toBe(false);
    expect(await softDeleteComment(db, bob, reply.id)).toEqual({ ok: true });
    expect((await latest(bob)).deleted_at).not.toBeNull();
    expect((await editComment(db, bob, reply.id, "back")).ok).toBe(false);
  });
});

describe("who sees what", () => {
  it("hides a hidden comment from visitors and other readers, not from its author or the admin", async () => {
    const mine = await latest(alice);
    await db.from("comments").update({ status: "hidden" }).eq("id", mine.id);
    const ids = async (viewer: Parameters<typeof listPostComments>[2]) =>
      (await listPostComments(db, publishedPostId, viewer)).threads.flatMap((t) => [
        t.comment.id,
        ...t.replies.map((r) => r.id),
      ]);

    expect(await ids(null)).not.toContain(mine.id);
    expect(await ids({ id: bob, seesHidden: false })).not.toContain(mine.id);
    expect(await ids({ id: alice, seesHidden: false })).toContain(mine.id);
    expect(await ids({ id: bob, seesHidden: true })).toContain(mine.id);

    await db.from("comments").update({ status: "visible" }).eq("id", mine.id);
    expect(await ids(null)).toContain(mine.id);
  });

  it("leaves soft-deleted comments out for everyone", async () => {
    const reply = await latest(bob);
    const thread = await listPostComments(db, publishedPostId, { id: bob, seesHidden: true });
    const all = thread.threads.flatMap((t) => [t.comment.id, ...t.replies.map((r) => r.id)]);
    expect(all).not.toContain(reply.id);
    expect(thread.userId).toBe(bob);
  });
});
