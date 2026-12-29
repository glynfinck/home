import "server-only";

import { z } from "zod";

import type { CommentWithAuthor, PostComments } from "@/lib/data/comments";
import { threadComments } from "@/lib/data/comments";
import type { DbClient } from "@/lib/supabase/server";

// Readers' comments under posts. The database grants the browser nothing
// (migration 20261201000000_api_only), so these are the rules: they run with
// the service role, and every one of them says whose row it may touch.

export const commentBodySchema = z
  .string()
  .trim()
  .min(1, "Comment cannot be empty")
  .max(4000, "Comment is too long (4000 characters max)");

/** Shaped like a row id; keeps junk out of the `or` filter and the queries. */
const isId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export type Viewer = { id: string; seesHidden: boolean } | null;
export type CommentResult = { ok: true } | { ok: false; error: string };

/**
 * A post's thread as `viewer` may see it: everyone sees visible comments,
 * an author also sees their own hidden ones, and the admin sees every one.
 * Soft-deleted comments are left out for everyone.
 */
export async function listPostComments(
  db: DbClient,
  postId: string,
  viewer: Viewer,
): Promise<PostComments> {
  let query = db
    .from("comments")
    .select("*, profiles(display_name, avatar_url)")
    .eq("post_id", postId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });
  if (!viewer) query = query.eq("status", "visible");
  else if (!viewer.seesHidden) query = query.or(`status.eq.visible,user_id.eq.${viewer.id}`);

  const { data, error } = await query;
  if (error) throw error;
  const all = data as CommentWithAuthor[];
  return { threads: threadComments(all), count: all.length, userId: viewer?.id ?? null };
}

/**
 * A new comment by `userId` on a published post. A reply must answer a
 * visible top-level comment on the same post: threads go one level deep.
 */
export async function addComment(
  db: DbClient,
  userId: string,
  input: { postId: string; parentId?: string | null; body: string },
): Promise<CommentResult> {
  const body = commentBodySchema.safeParse(input.body);
  if (!body.success) return { ok: false, error: body.error.issues[0].message };
  if (!isId(input.postId)) return { ok: false, error: "No such post." };

  const { data: post, error: postError } = await db
    .from("posts")
    .select("id")
    .eq("id", input.postId)
    .eq("status", "published")
    .lte("published_at", new Date().toISOString())
    .maybeSingle();
  if (postError) throw postError;
  if (!post) return { ok: false, error: "Comments are open on published posts only." };

  const parentId = input.parentId ?? null;
  if (parentId) {
    if (!isId(parentId)) return { ok: false, error: "That comment is gone." };
    const { data: parent, error: parentError } = await db
      .from("comments")
      .select("id")
      .eq("id", parentId)
      .eq("post_id", post.id)
      .is("parent_id", null)
      .eq("status", "visible")
      .is("deleted_at", null)
      .maybeSingle();
    if (parentError) throw parentError;
    if (!parent) return { ok: false, error: "You can only reply to a comment that's still up." };
  }

  const { error } = await db
    .from("comments")
    .insert({ post_id: post.id, parent_id: parentId, user_id: userId, body: body.data });
  if (error) throw error;
  return { ok: true };
}

/** A new body for `userId`'s own comment, which must not be deleted. */
export async function editComment(
  db: DbClient,
  userId: string,
  commentId: string,
  body: string,
): Promise<CommentResult> {
  const parsed = commentBodySchema.safeParse(body);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  if (!isId(commentId)) return { ok: false, error: "Could not update comment." };
  const { data, error } = await db
    .from("comments")
    .update({ body: parsed.data })
    .eq("id", commentId)
    .eq("user_id", userId)
    .is("deleted_at", null)
    .select("id");
  if (error) throw error;
  if (!data.length) return { ok: false, error: "Could not update comment." };
  return { ok: true };
}

/** `userId` takes down their own comment. It stays in the table, marked deleted. */
export async function softDeleteComment(
  db: DbClient,
  userId: string,
  commentId: string,
): Promise<CommentResult> {
  if (!isId(commentId)) return { ok: false, error: "Could not delete comment." };
  const { data, error } = await db
    .from("comments")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", commentId)
    .eq("user_id", userId)
    .is("deleted_at", null)
    .select("id");
  if (error) throw error;
  if (!data.length) return { ok: false, error: "Could not delete comment." };
  return { ok: true };
}
