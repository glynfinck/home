import { AdminPageHeader } from "@/components/admin/admin-chrome";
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
        command="ls comments --threads"
        title="Comments"
        description="Comments go live straight away. Hide or delete anything that doesn't belong."
      />
      <div className="mt-6">
        <CommentThreads comments={comments} now={now} />
      </div>
    </div>
  );
}
