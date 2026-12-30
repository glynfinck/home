import Link from "@/components/site/link";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { ADMIN_PAGES } from "@/components/admin/admin-pages";
import { AdminList, AdminListRow } from "@/components/admin/admin-list";
import { adminListPosts } from "@/lib/data/admin";
import { formatDate } from "@/lib/format";

export default async function AdminPostsPage() {
  const posts = await adminListPosts();
  const published = posts.filter((post) => post.status === "published").length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminPageHeader
        {...ADMIN_PAGES.posts}
        actions={
          <Button asChild size="sm">
            <Link href="/admin/posts/new">
              <Plus className="size-4" /> New post
            </Link>
          </Button>
        }
      />
      <AdminList
        summary={`${posts.length} posts · ${published} published`}
        hint="views · all time"
        empty="No posts yet. Write the first one."
      >
        {posts.map((post) => (
          <AdminListRow
            key={post.id}
            href={`/admin/posts/${post.id}`}
            status={post.status}
            title={post.title}
            meta={[
              `/blog/${post.slug}`,
              post.published_at ? formatDate(post.published_at) : `edited ${formatDate(post.updated_at)}`,
              post.tags.slice(0, 3).join(" · "),
            ]}
            aside={<span>{post.view_count.toLocaleString("en-US")} views</span>}
          />
        ))}
      </AdminList>
    </div>
  );
}
