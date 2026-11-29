"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, PanelRight, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { DeleteButton } from "@/components/admin/delete-button";
import {
  CharCount,
  DetailSection,
  DraftBanner,
  EditorBar,
  EditorFrame,
  Segmented,
  useLocalDraft,
  useShortcuts,
  useUnsavedGuard,
} from "@/components/admin/editor-shell";
import { MdxWriter, wordCount, type WriterMode } from "@/components/admin/mdx-writer";
import { TagPicker, type TagOption } from "@/components/admin/tag-picker";
import { ImageUploadField } from "@/components/admin/upload-fields";
import { deletePost, upsertPost, type PostInput } from "@/lib/actions/admin";
import { slugify } from "@/lib/format";
import { cn } from "@/lib/utils";

type Option = { id: string; slug: string; title: string; abstract?: string };

type PostFormValues = {
  id?: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  cover_image_url: string;
  tags: string[];
  tech_stack: string[];
  status: "draft" | "published" | "archived";
  published_at: string | null;
  paperIds: string[];
};

type View = WriterMode | "details";

const EXCERPT_MAX = 280;

/**
 * The post editor is a writing screen. Title and excerpt sit inline above the
 * MDX, the rendered preview sits beside it on a laptop, and everything that
 * isn't the words (publishing, URL, cover, tags, research) lives in a Details
 * drawer, which is a tab of its own on a phone.
 */
export function PostEditor({
  initial,
  papers,
  charts,
  tagOptions,
  stackOptions,
}: {
  initial: PostFormValues;
  papers: Option[];
  charts: { slug: string; title: string }[];
  tagOptions: TagOption[];
  stackOptions: TagOption[];
}) {
  const router = useRouter();
  const [values, setValues] = React.useState<PostFormValues>(initial);
  const [saved, setSaved] = React.useState<PostFormValues>(initial);
  const [slugTouched, setSlugTouched] = React.useState(Boolean(initial.id));
  const [view, setView] = React.useState<View>("split");
  const [drawer, setDrawer] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const draft = useLocalDraft(`admin-draft:post:${initial.id ?? "new"}`, values, saved);

  function set<K extends keyof PostFormValues>(key: K, value: PostFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  function save(next: PostFormValues = values) {
    startTransition(async () => {
      const result = await upsertPost(next as PostInput);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setValues(next);
      setSaved(next);
      toast.success(next.status === "published" ? "Post updated" : "Draft saved");
      if (!next.id && result.id) router.replace(`/admin/posts/${result.id}`);
      else router.refresh();
    });
  }

  useShortcuts({
    s: () => save(),
    "\\": () => setView((v) => (v === "split" ? "write" : "split")),
    ".": () => setDrawer((open) => !open),
  });

  const words = wordCount(values.content);
  const minutes = Math.max(1, Math.round(words / 230));
  const published = saved.status === "published";
  const slugChanged = published && values.slug !== saved.slug;
  const primary = published ? "Update post" : values.status === "published" ? "Publish" : "Save draft";

  const details = (
    <PostDetails
      values={values}
      set={set}
      setSlugTouched={setSlugTouched}
      slugChanged={slugChanged}
      minutes={minutes}
      papers={papers}
      tagOptions={tagOptions}
      stackOptions={stackOptions}
    />
  );

  return (
    <EditorFrame>
      <EditorBar
        backHref="/admin/posts"
        backLabel="posts"
        status={saved.id ? saved.status : "draft"}
        dirty={dirty}
        savedNote={saved.id ? "saved" : "not saved yet"}
      >
        {/* Laptop: Write | Split | Preview, plus a Details drawer.
            Phone: Write | Preview | Details as tabs. */}
        <Segmented
          className="hidden lg:inline-flex"
          value={view === "details" ? "split" : view}
          onChange={setView}
          options={[
            { value: "write", label: "Write" },
            { value: "split", label: "Split" },
            { value: "preview", label: "Preview" },
          ]}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="hidden lg:inline-flex"
          onClick={() => setDrawer(true)}
        >
          <PanelRight className="size-4" /> Details
        </Button>
        {saved.id ? (
          <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
            <Link href={`/admin/posts/${saved.id}/preview`} target="_blank">
              <ExternalLink className="size-4" /> Page
            </Link>
          </Button>
        ) : null}
        <Button size="sm" onClick={() => save()} disabled={pending}>
          {pending ? <Spinner /> : null} {primary}
        </Button>
      </EditorBar>

      <div className="border-b border-border/70 px-4 py-2 lg:hidden">
        <Segmented
          className="flex w-full [&>button]:flex-1"
          value={view === "split" ? "write" : view}
          onChange={setView}
          options={[
            { value: "write", label: "Write" },
            { value: "preview", label: "Preview" },
            { value: "details", label: "Details" },
          ]}
        />
      </div>

      <DraftBanner draft={draft} onRestore={setValues} />

      {!saved.id && papers.length > 0 && !values.title && !values.content ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border/70 bg-brand/5 px-4 py-2.5 sm:px-6">
          <span className="font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
            Start from a paper
          </span>
          <div className="flex flex-wrap gap-1.5">
            {papers.slice(0, 4).map((paper) => (
              <button
                key={paper.id}
                type="button"
                onClick={() =>
                  setValues((v) => ({
                    ...v,
                    title: paper.title,
                    slug: slugify(paper.title),
                    excerpt: (paper.abstract ?? "").slice(0, EXCERPT_MAX),
                    paperIds: [paper.id],
                    content: `What the paper set out to do, in a paragraph.\n\n## What it found\n\n## What I'd do differently\n\n<PaperCard slug="${paper.slug}" />\n`,
                  }))
                }
                className="max-w-64 truncate rounded-full border border-border/70 bg-background px-2.5 py-1 text-xs hover:border-brand hover:text-brand"
              >
                {paper.title}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {view === "details" ? (
        <div className="bg-card px-4 sm:px-6 lg:hidden">{details}</div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col bg-card/40">
          {view !== "preview" ? (
            <div className="px-4 pt-6 pb-4 sm:px-6">
              <textarea
                aria-label="Title"
                rows={1}
                value={values.title}
                placeholder="Title"
                onChange={(e) => {
                  set("title", e.target.value);
                  if (!slugTouched) set("slug", slugify(e.target.value));
                }}
                className="field-sizing-content w-full resize-none bg-transparent font-serif text-[28px] leading-tight font-semibold tracking-tight outline-none placeholder:text-muted-foreground/50 sm:text-[32px]"
              />
              <div className="mt-2 flex items-start gap-3">
                <textarea
                  aria-label="Excerpt"
                  rows={2}
                  value={values.excerpt}
                  placeholder="One or two sentences for the card, search results and link previews."
                  onChange={(e) => set("excerpt", e.target.value)}
                  className="field-sizing-content min-h-12 flex-1 resize-none bg-transparent font-serif text-[15px] leading-relaxed text-muted-foreground italic outline-none placeholder:text-muted-foreground/50"
                />
                <CharCount value={values.excerpt} max={EXCERPT_MAX} />
              </div>
            </div>
          ) : null}
          <MdxWriter
            className="flex-1"
            value={values.content}
            onChange={(content) => set("content", content)}
            mode={view}
            charts={charts}
            papers={papers.map((p) => ({ slug: p.slug, title: p.title }))}
            placeholder={"Start writing. Type / at the start of a line to insert a chart, figure or paper."}
            previewHeader={
              <>
                <h1 className="font-serif text-3xl font-semibold tracking-tight">
                  {values.title || "Untitled"}
                </h1>
                {values.excerpt ? (
                  <p className="mt-2 mb-6 font-serif text-muted-foreground italic">{values.excerpt}</p>
                ) : null}
              </>
            }
          />
          <div className="sticky bottom-0 flex shrink-0 flex-wrap gap-x-4 gap-y-1 border-t border-border/70 bg-card px-4 py-2 font-mono text-[11px] text-muted-foreground sm:px-6">
            <span>{words.toLocaleString("en-US")} words</span>
            <span>{minutes} min read</span>
            <span className="ml-auto hidden lg:inline">⌘S save · ⌘\ preview · ⌘. details</span>
          </div>
        </div>
      )}

      {/* Laptop drawer */}
      {drawer ? (
        <div className="fixed inset-0 z-50 hidden lg:block" role="dialog" aria-label="Post details">
          <button
            type="button"
            aria-label="Close details"
            className="absolute inset-0 bg-black/30"
            onClick={() => setDrawer(false)}
          />
          <div className="admin-rise absolute inset-y-0 right-0 flex w-[400px] flex-col border-l border-border/70 bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border/70 px-5 py-3 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
              Post details
              <button
                type="button"
                aria-label="Close details"
                onClick={() => setDrawer(false)}
                className="grid size-7 place-items-center rounded-md border border-border/70 hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5">{details}</div>
          </div>
        </div>
      ) : null}
    </EditorFrame>
  );
}

function PostDetails({
  values,
  set,
  setSlugTouched,
  slugChanged,
  minutes,
  papers,
  tagOptions,
  stackOptions,
}: {
  values: PostFormValues;
  set: <K extends keyof PostFormValues>(key: K, value: PostFormValues[K]) => void;
  setSlugTouched: (touched: boolean) => void;
  slugChanged: boolean;
  minutes: number;
  papers: Option[];
  tagOptions: TagOption[];
  stackOptions: TagOption[];
}) {
  const date = values.published_at ? values.published_at.slice(0, 10) : "";
  return (
    <div>
      <DetailSection
        title="Publish"
        note={values.published_at ? `live since ${date}` : "not published yet"}
      >
        <Segmented
          className="flex w-full [&>button]:flex-1"
          value={values.status}
          onChange={(status) => set("status", status)}
          options={[
            { value: "draft", label: "Draft" },
            { value: "published", label: "Published" },
            { value: "archived", label: "Archived" },
          ]}
        />
        <label className="grid gap-1.5">
          <span className="font-mono text-[11px] text-muted-foreground uppercase">Date</span>
          <Input
            type="date"
            value={date}
            onChange={(e) =>
              set("published_at", e.target.value ? new Date(`${e.target.value}T09:00:00Z`).toISOString() : null)
            }
            className="font-mono"
          />
          <span className="text-xs text-muted-foreground">
            Empty takes today&apos;s date the first time you publish.
          </span>
        </label>
        <label className="grid gap-1.5">
          <span className="font-mono text-[11px] text-muted-foreground uppercase">URL</span>
          <div className="flex items-center overflow-hidden rounded-md border border-input bg-background font-mono text-sm">
            <span className="shrink-0 pl-3 text-muted-foreground">/blog/</span>
            <input
              value={values.slug}
              onChange={(e) => {
                setSlugTouched(true);
                set("slug", slugify(e.target.value) || e.target.value);
              }}
              className="min-w-0 flex-1 bg-transparent py-2 pr-3 outline-none"
            />
          </div>
          {slugChanged ? (
            <span className="text-xs text-amber-700 dark:text-amber-300">
              This post is live. Links to the old URL will stop working after you save.
            </span>
          ) : null}
        </label>
      </DetailSection>

      <DetailSection title="Card and share preview" note="how the link looks">
        <div className="overflow-hidden rounded-lg border border-border/70 bg-background">
          <div
            className="relative aspect-[1200/630] bg-gradient-to-br from-indigo-500 to-emerald-500 bg-cover bg-center"
            style={values.cover_image_url ? { backgroundImage: `url(${JSON.stringify(values.cover_image_url)})` } : undefined}
          >
            <span className="absolute inset-x-3 bottom-2.5 font-serif text-base leading-tight font-semibold text-white drop-shadow">
              {values.title || "Untitled"}
            </span>
          </div>
          <p className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
            glyn.dev · {minutes} min read{values.tags[0] ? ` · ${values.tags[0]}` : ""}
          </p>
        </div>
        <ImageUploadField
          value={values.cover_image_url}
          onChange={(url) => set("cover_image_url", url)}
          prefix="covers"
        />
      </DetailSection>

      <DetailSection title="Tags">
        <div className="grid gap-1.5">
          <span className="font-mono text-[11px] text-muted-foreground uppercase">Topics</span>
          <TagPicker
            value={values.tags}
            onChange={(tags) => set("tags", tags)}
            options={tagOptions}
            placeholder="Search topics or type a new one"
          />
        </div>
        <div className="grid gap-1.5">
          <span className="font-mono text-[11px] text-muted-foreground uppercase">Technologies</span>
          <TagPicker
            value={values.tech_stack}
            onChange={(tech) => set("tech_stack", tech)}
            options={stackOptions}
            placeholder="Search technologies or type a new one"
          />
        </div>
      </DetailSection>

      {papers.length > 0 ? (
        <DetailSection title="Research" note="paper cards at the end">
          {papers.map((paper) => (
            <label key={paper.id} className="flex items-start gap-2.5 text-sm">
              <Checkbox
                className="mt-0.5"
                checked={values.paperIds.includes(paper.id)}
                onCheckedChange={(checked) =>
                  set(
                    "paperIds",
                    checked
                      ? [...values.paperIds, paper.id]
                      : values.paperIds.filter((id) => id !== paper.id),
                  )
                }
              />
              {paper.title}
            </label>
          ))}
        </DetailSection>
      ) : null}

      {values.id ? (
        <DetailSection title="Danger zone">
          <div className={cn("self-start")}>
            <DeleteButton
              label="Post"
              description="The post and its comments will be permanently deleted."
              action={() => deletePost(values.id!)}
              redirectTo="/admin/posts"
            />
          </div>
        </DetailSection>
      ) : null}
    </div>
  );
}
