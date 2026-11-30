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
 * A post's comments and who is reading them, fetched in the browser from
 * /api/comments/<postId> (lib/comments.ts decides what each reader sees).
 *
 * This used to run on the server, and that one session read was the only thing
 * making /blog/[slug] dynamic: no prerender, nothing to prefetch, so a click on
 * a post waited for the whole page to render before anything moved. Fetched
 * here, the article prerenders like projects and papers do and opens at once;
 * the thread fills in a moment later.
 */
export async function fetchPostComments(postId: string): Promise<PostComments> {
  const res = await fetch(`/api/comments/${encodeURIComponent(postId)}`, {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (!res.ok) throw new Error(`Comments answered ${res.status}`);
  return (await res.json()) as PostComments;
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
