"use client";

import * as React from "react";
import { MessageSquare } from "lucide-react";

import { CommentForm } from "@/components/site/comments/comment-form";
import { CommentItem } from "@/components/site/comments/comment-item";
import { CommentSignInPrompt } from "@/components/site/comments/comment-signin-prompt";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchPostComments, type PostComments } from "@/lib/data/comments";
import { createClient } from "@/lib/supabase/client";

/**
 * Re-reads the thread. Posting, editing and deleting call it once their server
 * action succeeds, since the thread is no longer part of the page's render.
 */
const ReloadComments = React.createContext<() => void>(() => {});
export const useReloadComments = () => React.useContext(ReloadComments);

/**
 * The comment thread under a post. Fetched in the browser so the post itself
 * can prerender (see `fetchPostComments`), and fetched again when the reader
 * signs in or out, which changes both the composer and what RLS lets them see.
 */
export function Comments({
  postId,
  postSlug,
}: {
  postId: string;
  postSlug: string;
}) {
  const [data, setData] = React.useState<PostComments | null>(null);
  const [failed, setFailed] = React.useState(false);

  const reload = React.useCallback(() => {
    fetchPostComments(createClient(), postId).then(
      (next) => {
        setData(next);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, [postId]);

  React.useEffect(() => {
    reload();
    const {
      data: { subscription },
    } = createClient().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") reload();
    });
    return () => subscription.unsubscribe();
  }, [reload]);

  if (!data) {
    return failed ? (
      <section id="comments" className="mt-12 border-t border-border/60 pt-8">
        <p className="text-sm text-muted-foreground">
          Comments didn&apos;t load. Refresh to try again.
        </p>
      </section>
    ) : (
      <CommentsSkeleton />
    );
  }

  const { threads, count, userId } = data;

  return (
    <ReloadComments.Provider value={reload}>
      <section id="comments" className="mt-12 border-t border-border/60 pt-8">
        <div className="flex items-center gap-2">
          <MessageSquare className="size-4 text-brand" />
          <h2 className="font-mono text-xs tracking-widest text-muted-foreground uppercase">
            {count} {count === 1 ? "comment" : "comments"}
          </h2>
        </div>

        <div className="mt-6">
          {userId ? (
            <CommentForm postId={postId} postSlug={postSlug} />
          ) : (
            <CommentSignInPrompt />
          )}
        </div>

        {threads.length > 0 ? (
          <div className="mt-8 space-y-7">
            {threads.map(({ comment, replies }) => (
              <div key={comment.id}>
                <CommentItem
                  comment={comment}
                  postId={postId}
                  postSlug={postSlug}
                  userId={userId}
                  canReply={userId !== null}
                />
                {replies.length > 0 ? (
                  <div className="mt-4 ml-5 space-y-4 border-l border-border/60 pl-5">
                    {replies.map((reply) => (
                      <CommentItem
                        key={reply.id}
                        comment={reply}
                        postId={postId}
                        postSlug={postSlug}
                        userId={userId}
                        canReply={userId !== null}
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
      </section>
    </ReloadComments.Provider>
  );
}

/** The heading and composer, at their real sizes, while the thread loads. */
function CommentsSkeleton() {
  return (
    <section
      aria-busy
      aria-label="Loading comments"
      className="mt-12 border-t border-border/60 pt-8"
    >
      <div className="flex items-center gap-2">
        <MessageSquare className="size-4 text-brand" />
        <Skeleton className="h-3.5 w-24" />
      </div>
      <Skeleton className="mt-6 h-[4.75rem] w-full" />
      <div className="mt-2 flex items-center justify-between">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-8 w-24" />
      </div>
    </section>
  );
}
