"use server";

import { allowed, currentUser } from "@/lib/actions/guard";
import * as comments from "@/lib/comments";
import { createAdminClient } from "@/lib/supabase/admin";

export type CommentActionState = { error?: string } | null;

// A reader's own comments. The rules (published posts only, one level of
// replies, only your own rows) live in lib/comments.ts.

const answer = (result: comments.CommentResult): CommentActionState =>
  result.ok ? null : { error: result.error };

export async function addComment(
  input: {
    postId: string;
    postSlug: string;
    parentId?: string | null;
  },
  body: string,
): Promise<CommentActionState> {
  const user = await currentUser();
  if (!user || !(await allowed("comments:write_own"))) return { error: "Sign in to comment." };
  try {
    return answer(
      await comments.addComment(createAdminClient(), user.id, {
        postId: input.postId,
        parentId: input.parentId,
        body,
      }),
    );
  } catch (error) {
    console.error("[addComment]", error);
    return { error: "Could not post comment. Please try again." };
  }
}

export async function editComment(
  input: { commentId: string; postSlug: string },
  body: string,
): Promise<CommentActionState> {
  const user = await currentUser();
  if (!user || !(await allowed("comments:write_own"))) return { error: "Sign in to edit your comment." };
  try {
    return answer(await comments.editComment(createAdminClient(), user.id, input.commentId, body));
  } catch (error) {
    console.error("[editComment]", error);
    return { error: "Could not update comment." };
  }
}

export async function deleteOwnComment(input: {
  commentId: string;
  postSlug: string;
}): Promise<CommentActionState> {
  const user = await currentUser();
  if (!user || !(await allowed("comments:write_own"))) return { error: "Sign in to delete your comment." };
  try {
    return answer(await comments.softDeleteComment(createAdminClient(), user.id, input.commentId));
  } catch (error) {
    console.error("[deleteOwnComment]", error);
    return { error: "Could not delete comment." };
  }
}
