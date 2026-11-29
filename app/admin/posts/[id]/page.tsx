import { notFound } from "next/navigation";

import { PostEditor } from "@/components/admin/post-editor";
import {
  adminGetPost,
  adminListCharts,
  adminListPapers,
  adminTagOptions,
} from "@/lib/data/admin";

export default async function EditPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [post, papers, charts, tagOptions, stackOptions] = await Promise.all([
    adminGetPost(id),
    adminListPapers(),
    adminListCharts(),
    adminTagOptions("topics"),
    adminTagOptions("stack"),
  ]);
  if (!post) notFound();

  return (
    <PostEditor
      initial={{
        id: post.id,
        title: post.title,
        slug: post.slug,
        excerpt: post.excerpt ?? "",
        content: post.content,
        cover_image_url: post.cover_image_url ?? "",
        tags: post.tags,
        tech_stack: post.tech_stack,
        status: post.status,
        published_at: post.published_at,
        paperIds: post.paperIds,
      }}
      papers={papers.map((p) => ({ id: p.id, slug: p.slug, title: p.title, abstract: p.abstract }))}
      charts={charts.map((c) => ({ slug: c.slug, title: c.title }))}
      tagOptions={tagOptions}
      stackOptions={stackOptions}
    />
  );
}
