import type { Metadata } from "next";
import { Suspense } from "react";

import { PostListSkeleton } from "@/components/site/loading-shell";
import { PageHeader } from "@/components/site/page-header";
import { PostLog } from "@/components/site/post-log";
import { TagFilter } from "@/components/site/tag-filter";
import { SITE_COMMANDS } from "@/lib/commands";
import { getAllTags, getPublishedPosts } from "@/lib/data/posts";

export const metadata: Metadata = {
  title: "Blog",
  description:
    "Writing on software engineering, research, and the experiments in between.",
};

export default function BlogPage() {
  return (
    // The navbar's full width, like Projects and Research, so both edges of
    // the list line up with the bars above and below it. The excerpts cap
    // their own measure inside the rows.
    <section className="mx-auto w-full max-w-5xl px-6 py-16">
      <PageHeader
        command={SITE_COMMANDS.blog}
        title="Writing"
        description="Software engineering, research, and the experiments in between."
      />

      {/* Inline rather than a loading.tsx: a route-level loading file here
          would sit above [slug] and tag/[tag] and commit HTTP 200 before
          either could call notFound(). See components/site/loading-shell. */}
      <Suspense fallback={<PostListSkeleton />}>
        <PostList />
      </Suspense>
    </section>
  );
}

async function PostList() {
  const [posts, tags] = await Promise.all([getPublishedPosts(), getAllTags()]);

  return (
    <>
      <div className="mt-6">
        <TagFilter tags={tags} total={posts.length} />
      </div>
      <PostLog posts={posts} className="mt-10" />
      {posts.length === 0 ? (
        <p className="mt-10 text-muted-foreground">No posts yet.</p>
      ) : null}
    </>
  );
}
