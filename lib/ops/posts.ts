import "server-only";

import { z } from "zod";

import { adminGetPost, adminListPosts } from "@/lib/data/admin";
import { CACHE_TAGS } from "@/lib/data/settings";
import { estimateReadingMinutes, slugify } from "@/lib/format";
import {
  OpError,
  byIdOrSlug,
  dbError,
  defineOp,
  defined,
  idSchema,
  parseOr,
  saveInput,
  slugSchema,
  statusSchema,
  type OpContext,
} from "@/lib/ops/define";

export const postSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  slug: slugSchema,
  excerpt: z.string().trim().describe("One or two sentences for lists and link previews"),
  content: z.string().describe("The post body in MDX"),
  cover_image_url: z.string().trim().describe("Public URL from upload_media, or empty"),
  tags: z.array(z.string().trim().min(1)).max(12).describe("Topics"),
  tech_stack: z.array(z.string().trim().min(1)).max(20).describe("Technologies (shown with logos)"),
  status: statusSchema,
  published_at: z.string().nullable().describe("ISO time; stamped on first publish when empty"),
  paperIds: z.array(idSchema).describe("Research papers the post references"),
});

export type PostFields = z.infer<typeof postSchema>;

const NEW_POST: Omit<PostFields, "title" | "slug"> = {
  excerpt: "",
  content: "",
  cover_image_url: "",
  tags: [],
  tech_stack: [],
  status: "draft",
  published_at: null,
  paperIds: [],
};

async function findPostId({ supabase }: OpContext, id?: string, slug?: string) {
  if (id) return id;
  const { data, error } = await supabase.from("posts").select("id").eq("slug", slug!).maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw new OpError(`No post with the slug “${slug}”`);
  return data.id;
}

export const listPosts = defineOp({
  name: "list_posts",
  about: "List every blog post, drafts too, newest edit first: id, slug, title, status, tags and views",
  effect: "read",
  permission: "admin:read",
  input: z.object({}),
  run: async ({ supabase }) => ({ data: { posts: await adminListPosts(supabase) } }),
});

export const getPost = defineOp({
  name: "get_post",
  about: "Read one blog post in full, by id or slug: its MDX body, tags, status and linked papers",
  effect: "read",
  permission: "admin:read",
  input: byIdOrSlug,
  run: async (ctx, { id, slug }) => {
    const post = await adminGetPost(await findPostId(ctx, id, slug), ctx.supabase);
    if (!post) throw new OpError("No such post");
    return { data: post };
  },
});

export const savePost = defineOp({
  name: "save_post",
  about:
    "Create a blog post, or change one by id giving only the fields that change. A new post needs a title; its slug defaults from the title and it starts as a draft. Publishing stamps published_at",
  effect: "write",
  permission: "posts:write",
  input: saveInput(postSchema),
  run: async (ctx, { id, ...given }) => {
    const { supabase } = ctx;
    let current: Partial<PostFields> = NEW_POST;
    if (id) {
      const post = await adminGetPost(id, supabase);
      if (!post) throw new OpError("No such post");
      current = {
        title: post.title,
        slug: post.slug,
        excerpt: post.excerpt ?? "",
        content: post.content,
        cover_image_url: post.cover_image_url ?? "",
        tags: post.tags,
        tech_stack: post.tech_stack ?? [],
        status: post.status,
        published_at: post.published_at,
        paperIds: post.paperIds,
      };
    }
    const merged = { ...current, ...defined(given) };
    if (!merged.slug && merged.title) merged.slug = slugify(merged.title);
    const { paperIds, ...fields } = parseOr(postSchema, merged);

    const row = {
      ...fields,
      excerpt: fields.excerpt || null,
      cover_image_url: fields.cover_image_url || null,
      reading_minutes: estimateReadingMinutes(fields.content),
      // First publish stamps published_at automatically
      published_at:
        fields.status === "published" && !fields.published_at
          ? new Date().toISOString()
          : fields.published_at,
    };

    const query = id
      ? supabase.from("posts").update(row).eq("id", id).select("id, slug")
      : supabase.from("posts").insert(row).select("id, slug");
    const { data, error } = await query.single();
    if (error) throw dbError(error, { "23505": "Slug already in use" });

    // Sync post ↔ paper references
    await supabase.from("post_papers").delete().eq("post_id", data.id);
    if (paperIds.length > 0) {
      const { error: linkError } = await supabase
        .from("post_papers")
        .insert(paperIds.map((paper_id) => ({ post_id: data.id, paper_id })));
      if (linkError) throw dbError(linkError);
    }

    return {
      data,
      revalidate: {
        // "Discussed in" backlinks live on paper pages
        tags: [CACHE_TAGS.posts, CACHE_TAGS.post(data.slug), CACHE_TAGS.research],
      },
    };
  },
});

export const deletePost = defineOp({
  name: "delete_post",
  about: "Delete a blog post and its comments for good. To hide one instead, save it with status archived",
  effect: "write",
  permission: "posts:write",
  destructive: true,
  input: z.object({ id: idSchema }),
  run: async ({ supabase }, { id }) => {
    const { error } = await supabase.from("posts").delete().eq("id", id);
    if (error) throw dbError(error);
    return { data: { id }, revalidate: { tags: [CACHE_TAGS.posts, CACHE_TAGS.research] } };
  },
});
