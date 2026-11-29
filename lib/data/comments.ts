import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";
import type { Tables } from "@/types/helpers";

export type CommentWithAuthor = Tables<"comments"> & {
  profiles: Pick<Tables<"profiles">, "display_name" | "avatar_url"> | null;
};

export type CommentThread = {
  comment: CommentWithAuthor;
  replies: CommentWithAuthor[];
};

export type PostComments = {
  threads: CommentThread[];
  count: number;
  userId: string | null;
};

/**
 * A post's comments and who is reading them, fetched in the browser.
 *
 * This used to run on the server, and that one session read was the only thing
 * making /blog/[slug] dynamic: no prerender, nothing to prefetch, so a click on
 * a post waited for the whole page to render before anything moved. Fetched
 * here, the article prerenders like projects and papers do and opens at once;
 * the thread fills in a moment later. It runs under the reader's own RLS, so
 * visitors see visible comments and admins also see hidden ones, as before.
 */
export async function fetchPostComments(
  supabase: SupabaseClient<Database>,
  postId: string,
): Promise<PostComments> {
  const [{ data: comments, error }, { data: userData }] = await Promise.all([
    supabase
      .from("comments")
      // RLS may return soft-deleted rows to their owner/admin; hide them
      // from the thread for everyone.
      .select("*, profiles(display_name, avatar_url)")
      .eq("post_id", postId)
      .is("deleted_at", null)
      .order("created_at", { ascending: true }),
    supabase.auth.getUser(),
  ]);

  if (error) throw error;

  const all = comments as CommentWithAuthor[];
  return {
    threads: threadComments(all),
    count: all.length,
    userId: userData.user?.id ?? null,
  };
}

/** Top-level comments, oldest first, each with its replies. */
export function threadComments(all: CommentWithAuthor[]): CommentThread[] {
  const topLevel = all.filter((c) => c.parent_id === null);
  const replies = all.filter((c) => c.parent_id !== null);

  const threads: CommentThread[] = topLevel.map((comment) => ({
    comment,
    replies: replies.filter((r) => r.parent_id === comment.id),
  }));

  // Replies whose parent was soft-deleted/hidden still deserve a home
  const orphaned = replies.filter(
    (r) => !topLevel.some((c) => c.id === r.parent_id),
  );
  for (const orphan of orphaned) {
    threads.push({ comment: orphan, replies: [] });
  }
  threads.sort(
    (a, b) =>
      new Date(a.comment.created_at).getTime() -
      new Date(b.comment.created_at).getTime(),
  );
  return threads;
}
