import "server-only";

import { z } from "zod";

import { adminListComments } from "@/lib/data/admin";
import { dbError, defineOp, idSchema } from "@/lib/ops/define";

const COMMENT_PATHS = [{ path: "/blog/[slug]", type: "page" as const }];

export const listComments = defineOp({
  name: "list_comments",
  about: "List the latest 200 comments, newest first, hidden ones too: who wrote it, on which post, and its status",
  effect: "read",
  permission: "admin:read",
  input: z.object({}),
  run: async ({ supabase }) => {
    const comments = await adminListComments(supabase);
    return {
      data: {
        comments: comments.map((c) => ({
          id: c.id,
          body: c.body,
          status: c.status,
          createdAt: c.created_at,
          parentId: c.parent_id,
          author: c.profiles?.display_name ?? null,
          post: c.posts ? { slug: c.posts.slug, title: c.posts.title } : null,
        })),
      },
    };
  },
});

export const setCommentStatus = defineOp({
  name: "set_comment_status",
  about: "Hide a comment from the site, or show a hidden one again",
  effect: "write",
  permission: "comments:write",
  input: z.object({ commentId: idSchema, status: z.enum(["visible", "hidden"]) }),
  run: async ({ supabase }, { commentId, status }) => {
    const { error } = await supabase.rpc("moderate_comment", { comment_id: commentId, new_status: status });
    if (error) throw dbError(error);
    return { data: { id: commentId, status }, revalidate: { paths: COMMENT_PATHS } };
  },
});

export const deleteComment = defineOp({
  name: "delete_comment",
  about: "Delete a comment and its replies for good. To take one off the site but keep it, use set_comment_status hidden",
  effect: "write",
  permission: "comments:write",
  destructive: true,
  input: z.object({ commentId: idSchema }),
  run: async ({ supabase }, { commentId }) => {
    const { error } = await supabase.from("comments").delete().eq("id", commentId);
    if (error) throw dbError(error);
    return { data: { id: commentId }, revalidate: { paths: COMMENT_PATHS } };
  },
});
