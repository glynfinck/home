import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { ADMIN_PAGES } from "@/components/admin/admin-pages";
import { CommentThreads } from "@/components/admin/comment-threads";
import { adminListComments } from "@/lib/data/admin";

export default async function AdminCommentsPage() {
  const comments = await adminListComments();
  // Read once on the server so "this week" agrees between render and hydration.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();

  return (
    <div className="mx-auto max-w-4xl">
      <AdminPageHeader
        {...ADMIN_PAGES.comments}
      />
      <div className="mt-6">
        <CommentThreads comments={comments} now={now} />
      </div>
    </div>
  );
}
