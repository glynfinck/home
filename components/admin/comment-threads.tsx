"use client";

import * as React from "react";
import Link from "@/components/site/link";

import { Segmented } from "@/components/admin/editor-shell";
import { ModerationActions } from "@/components/admin/comment-moderation";
import type { AdminComment } from "@/lib/data/admin";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type Filter = "all" | "new" | "hidden";

const WEEK = 7 * 24 * 60 * 60 * 1000;

/**
 * Comments grouped by post and threaded the way readers see them, so a reply
 * is read with what it answers. A filter narrows to the last week or to what
 * has been hidden; a thread shows whole whenever any comment in it matches.
 */
export function CommentThreads({
  comments,
  now,
}: {
  comments: AdminComment[];
  now: number;
}) {
  const [filter, setFilter] = React.useState<Filter>("all");

  const matches = (c: AdminComment) =>
    filter === "all"
      ? true
      : filter === "new"
        ? now - new Date(c.created_at).getTime() < WEEK
        : c.status === "hidden" || Boolean(c.deleted_at);

  const counts = {
    new: comments.filter((c) => now - new Date(c.created_at).getTime() < WEEK).length,
    hidden: comments.filter((c) => c.status === "hidden" || c.deleted_at).length,
  };

  // post -> top-level comments (oldest first), each with its replies.
  const byId = new Map(comments.map((c) => [c.id, c]));
  const children = new Map<string, AdminComment[]>();
  for (const c of comments) {
    if (c.parent_id && byId.has(c.parent_id)) {
      const list = children.get(c.parent_id) ?? [];
      list.push(c);
      children.set(c.parent_id, list);
    }
  }
  const roots = comments.filter((c) => !c.parent_id || !byId.has(c.parent_id));
  const threadMatches = (c: AdminComment): boolean =>
    matches(c) || (children.get(c.id) ?? []).some(threadMatches);

  const posts = new Map<string, { slug: string; title: string; latest: number; roots: AdminComment[] }>();
  for (const root of roots) {
    if (!threadMatches(root)) continue;
    const key = root.posts?.slug ?? "unknown";
    const entry = posts.get(key) ?? {
      slug: key,
      title: root.posts?.title ?? "Unknown post",
      latest: 0,
      roots: [],
    };
    entry.roots.push(root);
    entry.latest = Math.max(entry.latest, new Date(root.created_at).getTime());
    posts.set(key, entry);
  }
  const groups = [...posts.values()].sort((a, b) => b.latest - a.latest);

  return (
    <div>
      <Segmented
        className="flex w-full sm:inline-flex sm:w-auto [&>button]:flex-1"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: `All ${comments.length}` },
          { value: "new", label: `This week ${counts.new}` },
          { value: "hidden", label: `Hidden ${counts.hidden}` },
        ]}
      />

      <div className="mt-5 grid gap-4">
        {groups.map((group, i) => (
          <section
            key={group.slug}
            className="admin-rise overflow-hidden rounded-xl border border-border/70 bg-card"
            style={{ "--i": i } as React.CSSProperties}
          >
            <header className="flex items-baseline justify-between gap-3 border-b border-border/70 px-4 py-2.5">
              <Link
                href={`/blog/${group.slug}#comments`}
                className="min-w-0 truncate font-medium tracking-tight transition-colors duration-150 hover:text-brand"
              >
                {group.title}
              </Link>
              <span className="hidden shrink-0 font-mono text-[11px] text-muted-foreground sm:inline">
                /blog/{group.slug}
              </span>
            </header>
            <div className="divide-y divide-border/50">
              {group.roots
                .slice()
                .sort((a, b) => a.created_at.localeCompare(b.created_at))
                .map((root) => (
                  <Thread
                    key={root.id}
                    comment={root}
                    childrenOf={children}
                    matches={matches}
                    now={now}
                    depth={0}
                  />
                ))}
            </div>
          </section>
        ))}
        {groups.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
            {filter === "all" ? "No comments yet." : "Nothing here."}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Thread({
  comment,
  childrenOf,
  matches,
  now,
  depth,
}: {
  comment: AdminComment;
  childrenOf: Map<string, AdminComment[]>;
  matches: (c: AdminComment) => boolean;
  now: number;
  depth: number;
}) {
  const replies = (childrenOf.get(comment.id) ?? [])
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const muted = comment.status === "hidden" || Boolean(comment.deleted_at);
  const fresh = now - new Date(comment.created_at).getTime() < WEEK;
  const name = comment.profiles?.display_name ?? "Anonymous";

  return (
    <div className={cn(depth > 0 && "ml-4 border-l border-border/70 sm:ml-6")}>
      <div
        className={cn(
          "flex items-start gap-3 px-4 py-3",
          !matches(comment) && "opacity-55",
          muted && "opacity-50",
        )}
      >
        <span
          aria-hidden
          className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-border/70 bg-background font-mono text-[11px] text-muted-foreground uppercase"
        >
          {name.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
            <span className="font-medium">{name}</span>
            <time className="font-mono text-[11px] text-muted-foreground">
              {formatDate(comment.created_at)}
            </time>
            {fresh ? (
              <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">new</span>
            ) : null}
            {comment.status === "hidden" ? (
              <span className="font-mono text-[11px] text-muted-foreground">hidden</span>
            ) : null}
            {comment.deleted_at ? (
              <span className="font-mono text-[11px] text-muted-foreground">deleted by author</span>
            ) : null}
          </div>
          <p className="mt-1 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap text-muted-foreground">
            {comment.body}
          </p>
        </div>
        {!comment.deleted_at ? (
          <ModerationActions commentId={comment.id} status={comment.status} />
        ) : null}
      </div>
      {replies.map((reply) => (
        <Thread
          key={reply.id}
          comment={reply}
          childrenOf={childrenOf}
          matches={matches}
          now={now}
          depth={depth + 1}
        />
      ))}
    </div>
  );
}
