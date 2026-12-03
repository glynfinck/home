"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { DeleteButton } from "@/components/admin/delete-button";
import {
  CharCount,
  DetailSection,
  DraftBanner,
  EditorColumns,
  EditorHeader,
  EditorShell,
  EditorTab,
  Field,
  Segmented,
  LivePreview,
  useLocalDraft,
  useShortcuts,
  useTabParam,
  useUnsavedGuard,
} from "@/components/admin/editor-shell";
import {
  MdxToolbar,
  MdxWriter,
  useMdxWriter,
  wordCount,
  type WriterMode,
} from "@/components/admin/mdx-writer";
import { TagPicker, type TagOption } from "@/components/admin/tag-picker";
import { ImageUploadField } from "@/components/admin/upload-fields";
import { deletePost, upsertPost, type PostInput } from "@/lib/actions/admin";
import { slugify } from "@/lib/format";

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

type Tab = "write" | "card" | "settings";

const TABS: { value: Tab; label: string }[] = [
  { value: "write", label: "Write" },
  { value: "card", label: "Card & sharing" },
  { value: "settings", label: "Settings" },
];

const EXCERPT_MAX = 280;

/**
 * The post editor is a writing screen. Title and excerpt sit at the top of
 * the source and scroll away with it, with the rendered preview beside it on
 * a laptop. What isn't the words lives on two more tabs: how the post looks
 * as a card and a shared link, and publishing.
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
  const [tab, setTab] = useTabParam(TABS.map((t) => t.value), "write");
  const [mode, setMode] = React.useState<WriterMode>("split");
  const [pending, startTransition] = React.useTransition();

  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const draft = useLocalDraft(`admin-draft:post:${initial.id ?? "new"}`, values, saved);

  function set<K extends keyof PostFormValues>(key: K, value: PostFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  const paperOptions = React.useMemo(
    () => papers.map((p) => ({ slug: p.slug, title: p.title })),
    [papers],
  );
  const writer = useMdxWriter({
    value: values.content,
    onChange: (content) => set("content", content),
    charts,
    papers: paperOptions,
  });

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
      if (!next.id && result.id) router.replace(`/admin/posts/${result.id}${window.location.search}`);
      else router.refresh();
    });
  }

  useShortcuts({
    s: () => save(),
    "\\": () => setMode((m) => (m === "split" ? "write" : "split")),
  });

  const words = wordCount(values.content);
  const minutes = Math.max(1, Math.round(words / 230));
  const published = saved.status === "published";
  const slugChanged = published && values.slug !== saved.slug;
  const primary = published ? "Update post" : values.status === "published" ? "Publish" : "Save draft";
  const primaryShort = published ? "Update" : values.status === "published" ? "Publish" : "Save";

  const startFromPaper =
    !saved.id && papers.length > 0 && !values.title && !values.content ? (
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
    ) : null;

  return (
    <EditorShell
      label="Post editor"
      tabs={TABS}
      tab={tab}
      onTabChange={setTab}
      header={
        <EditorHeader
          backHref="/admin/posts"
          backLabel="posts"
          address={values.slug || "new"}
          status={saved.id ? saved.status : "draft"}
          dirty={dirty}
          savedNote={saved.id ? "saved" : "not saved yet"}
          viewHref={saved.id ? `/admin/posts/${saved.id}/preview` : undefined}
          viewLabel="Preview page"
          onSave={() => save()}
          saving={pending}
          saveLabel={primary}
          saveShortLabel={primaryShort}
        />
      }
      toolbar={
        tab === "write" ? (
          <MdxToolbar
            writer={writer}
            mode={mode}
            onModeChange={setMode}
            meta={`${words.toLocaleString("en-US")} words · ${minutes} min read`}
          />
        ) : null
      }
      notice={<DraftBanner draft={draft} onRestore={setValues} />}
    >
      <EditorTab value="write" scroll={false}>
        <MdxWriter
          writer={writer}
          mode={mode}
          placeholder={"Start writing. Type / at the start of a line to insert a chart, figure or paper."}
          sourceHeader={
            <>
              {startFromPaper}
              <div className="px-4 pt-6 pb-2 sm:px-6">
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
                    className="field-sizing-content min-h-12 flex-1 resize-none bg-transparent font-serif text-base leading-relaxed md:text-[15px] text-muted-foreground italic outline-none placeholder:text-muted-foreground/50"
                  />
                  <CharCount value={values.excerpt} max={EXCERPT_MAX} />
                </div>
              </div>
            </>
          }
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
      </EditorTab>

      <EditorTab value="card">
        <EditorColumns
          sideFirst
          sideClassName="bg-background"
          side={<ShareCard values={values} minutes={minutes} />}
        >
          <PostCardFields
            values={values}
            set={set}
            tagOptions={tagOptions}
            stackOptions={stackOptions}
          />
        </EditorColumns>
      </EditorTab>

      <EditorTab value="settings">
        <PostSettings
          values={values}
          set={set}
          setSlugTouched={setSlugTouched}
          slugChanged={slugChanged}
          papers={papers}
        />
      </EditorTab>
    </EditorShell>
  );
}

type SetField = <K extends keyof PostFormValues>(key: K, value: PostFormValues[K]) => void;

function PostSettings({
  values,
  set,
  setSlugTouched,
  slugChanged,
  papers,
}: {
  values: PostFormValues;
  set: SetField;
  setSlugTouched: (touched: boolean) => void;
  slugChanged: boolean;
  papers: Option[];
}) {
  const date = values.published_at ? values.published_at.slice(0, 10) : "";
  const side =
    papers.length > 0 || values.id ? (
      <>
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
            <div className="self-start">
              <DeleteButton
                label="Post"
                description="The post and its comments will be permanently deleted."
                action={() => deletePost(values.id!)}
                redirectTo="/admin/posts"
              />
            </div>
          </DetailSection>
        ) : null}
      </>
    ) : null;

  return (
    <EditorColumns side={side}>
      <DetailSection
        title="Publish"
        note={values.published_at ? `live since ${date}` : "not published yet"}
      >
        <Segmented
          className="flex w-full [&>button]:flex-1 sm:max-w-sm"
          value={values.status}
          onChange={(status) => set("status", status)}
          options={[
            { value: "draft", label: "Draft" },
            { value: "published", label: "Published" },
            { value: "archived", label: "Archived" },
          ]}
        />
        <Field label="Date">
          <Input
            type="date"
            value={date}
            onChange={(e) =>
              set("published_at", e.target.value ? new Date(`${e.target.value}T09:00:00Z`).toISOString() : null)
            }
            className="font-mono sm:max-w-sm"
          />
        </Field>
        <p className="-mt-1.5 text-xs text-muted-foreground">
          Empty takes today&apos;s date the first time you publish.
        </p>
        <Field label="URL">
          <div className="flex items-center overflow-hidden rounded-md border border-input bg-background font-mono text-base md:text-sm">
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
        </Field>
        {slugChanged ? (
          <p className="-mt-1.5 text-xs text-amber-700 dark:text-amber-300">
            This post is live. Links to the old URL will stop working after you save.
          </p>
        ) : null}
      </DetailSection>
    </EditorColumns>
  );
}

/** The card's image and the post's tags. */
function PostCardFields({
  values,
  set,
  tagOptions,
  stackOptions,
}: {
  values: PostFormValues;
  set: SetField;
  tagOptions: TagOption[];
  stackOptions: TagOption[];
}) {
  return (
    <>
      <DetailSection title="Card">
        <Field label="Card image" aside="1200 × 630">
          <ImageUploadField
            value={values.cover_image_url}
            onChange={(url) => set("cover_image_url", url)}
            prefix="covers"
          />
        </Field>
      </DetailSection>

      <DetailSection title="Tags">
        <Field label="Topics">
          <TagPicker
            value={values.tags}
            onChange={(tags) => set("tags", tags)}
            options={tagOptions}
            placeholder="Search topics or type a new one"
          />
        </Field>
        <Field label="Technologies">
          <TagPicker
            value={values.tech_stack}
            onChange={(tech) => set("tech_stack", tech)}
            options={stackOptions}
            placeholder="Search technologies or type a new one"
          />
        </Field>
      </DetailSection>
    </>
  );
}

/** The post as a shared link (and the blog's card) draws it. */
function ShareCard({ values, minutes }: { values: PostFormValues; minutes: number }) {
  return (
    <LivePreview label="Card and share preview" note="how the link looks" className="max-w-xl">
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
    </LivePreview>
  );
}
