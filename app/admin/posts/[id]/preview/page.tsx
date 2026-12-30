import "katex/dist/katex.min.css";

import Link from "@/components/site/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { ArticleEnd } from "@/components/site/article-end";
import { Chip } from "@/components/site/chip";
import { TagIcon } from "@/components/site/tag-icon";
import { TagRow } from "@/components/site/tag-row";
import { Toc } from "@/components/site/toc";
import { adminGetPost } from "@/lib/data/admin";
import { getTagIconMap } from "@/lib/data/tag-kinds";
import { formatDate } from "@/lib/format";
import { Mdx } from "@/lib/mdx";
import { extractToc } from "@/lib/toc";

/**
 * Full-fidelity draft preview: the same MDX pipeline and the same layout as
 * the public post (app/(site)/blog/[slug]/page.tsx). The admin's <main> is the
 * site's max-w-5xl px-6 column, so the contents rail starts under the
 * wordmark, the prose is the post's own measure, and from xl sidenotes float
 * into the same right gutter. Keep the grid in sync with the public page.
 */
export default async function PostPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [post, tagIcons] = await Promise.all([
    adminGetPost(id),
    getTagIconMap(),
  ]);
  if (!post) notFound();
  const toc = extractToc(post.content);

  return (
    <div className="lg:grid lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-x-8 xl:grid-cols-[10rem_minmax(0,1fr)_11rem]">
      <div className="hidden lg:block">
        <Toc entries={toc} variant="rail" />
      </div>

      <article className="min-w-0">
        <div className="mb-8 flex items-center justify-between gap-3 rounded-lg border border-dashed border-brand/40 bg-brand/5 px-4 py-2">
          <p className="font-mono text-xs text-brand">
            preview · {post.status}
          </p>
          <Link
            href={`/admin/posts/${post.id}`}
            className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3" />
            {/* "Back to editor" wraps beside the status on a 320px phone. */}
            <span className="max-[379px]:hidden">Back to editor</span>
            <span className="min-[380px]:hidden">Editor</span>
          </Link>
        </div>

        <header>
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-muted-foreground">
            <time>{formatDate(post.published_at) || "unpublished"}</time>
            {post.reading_minutes ? (
              <span>· {post.reading_minutes} min read</span>
            ) : null}
          </div>
          <h1
            className="article-title mt-3"
            data-long={post.title.length > 64 || undefined}
          >
            {post.title}
          </h1>
          {post.excerpt ? (
            <p className="mt-4 text-lg leading-relaxed wrap-break-word text-muted-foreground">
              {post.excerpt}
            </p>
          ) : null}
          {post.tags.length + post.tech_stack.length > 0 ? (
            <div className="mt-5 space-y-2">
              {post.tags.length > 0 ? (
                <TagRow label="topics">
                  {post.tags.map((tag) => (
                    <Chip key={tag}>{tag}</Chip>
                  ))}
                </TagRow>
              ) : null}
              {post.tech_stack.length > 0 ? (
                <TagRow label="stack">
                  {post.tech_stack.map((tag) => (
                    <Chip key={tag}>
                      <TagIcon tag={tag} uploaded={tagIcons} />
                      {tag}
                    </Chip>
                  ))}
                </TagRow>
              ) : null}
            </div>
          ) : null}
        </header>

        <div className="mt-10 border-t border-border/60 pt-10">
          <div className="lg:hidden">
            <Toc entries={toc} variant="inline" />
          </div>
          <Mdx source={post.content} />
          <ArticleEnd />
        </div>
      </article>
    </div>
  );
}
