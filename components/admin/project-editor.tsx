"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { GitHubIcon } from "@/components/site/social-icons";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { DeleteButton } from "@/components/admin/delete-button";
import {
  CharCount,
  DetailSection,
  DraftBanner,
  EditorHeader,
  EditorShell,
  EditorTab,
  Field,
  Segmented,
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
import { ProjectCard } from "@/components/site/project-card";
import { ProjectCover } from "@/components/site/project-cover";
import {
  deleteProject,
  upsertProject,
  type ProjectInput,
} from "@/lib/actions/admin";
import { fetchGithubRepo } from "@/lib/actions/github-repo";
import type { Project } from "@/lib/data/projects";
import { slugify } from "@/lib/format";
import { cn } from "@/lib/utils";

type ProjectFormValues = Omit<ProjectInput, "id"> & { id?: string };
type Tab = "card" | "banner" | "writeup" | "settings";

const TABS: { value: Tab; label: string }[] = [
  { value: "card", label: "Card" },
  { value: "banner", label: "Banner" },
  { value: "writeup", label: "Write-up" },
  { value: "settings", label: "Settings" },
];

const SUMMARY_MAX = 200;

/**
 * A project shows up on the site as a card (lists and the home page) and as
 * its own page, which opens with a banner and goes on to the write-up. The
 * editor has a tab for each of those, plus one for publishing, and each tab
 * shows what you're editing as the site draws it.
 */
export function ProjectEditor({
  initial,
  tagOptions,
  topicOptions,
}: {
  initial: ProjectFormValues;
  tagOptions: TagOption[];
  topicOptions: TagOption[];
}) {
  const router = useRouter();
  const [values, setValues] = React.useState(initial);
  const [saved, setSaved] = React.useState(initial);
  const [slugTouched, setSlugTouched] = React.useState(Boolean(initial.id));
  const [tab, setTab] = useTabParam(TABS.map((t) => t.value), "card");
  const [mode, setMode] = React.useState<WriterMode>("split");
  const [pending, startTransition] = React.useTransition();

  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const draft = useLocalDraft(
    `admin-draft:project:${initial.id ?? "new"}`,
    values,
    saved,
  );

  function set<K extends keyof ProjectFormValues>(
    key: K,
    value: ProjectFormValues[K],
  ) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  const writer = useMdxWriter({
    value: values.content,
    onChange: (content) => set("content", content),
    imagePrefix: "projects",
  });

  function save() {
    const next = values;
    startTransition(async () => {
      const result = await upsertProject(next as ProjectInput);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSaved(next);
      toast.success("Project saved");
      if (!next.id && result.id) router.replace(`/admin/projects/${result.id}${window.location.search}`);
      else router.refresh();
    });
  }

  useShortcuts({
    s: save,
    "\\": () => setMode((m) => (m === "split" ? "write" : "split")),
  });

  // What the site's own components need to draw the card and the banner.
  const asProject = {
    ...values,
    id: values.id ?? "new",
    title: values.title || "Untitled project",
    summary: values.summary || "One or two sentences about the project.",
    cover_image_url: values.cover_image_url || null,
    page_image_url: values.page_image_url || null,
    github_url: values.github_url || null,
    live_url: values.live_url || null,
  } as unknown as Project;

  const published = saved.status === "published";
  const slugChanged = published && values.slug !== saved.slug;
  const words = wordCount(values.content);

  return (
    <EditorShell
      label="Project editor"
      tabs={TABS}
      tab={tab}
      onTabChange={setTab}
      header={
        <EditorHeader
          backHref="/admin/projects"
          backLabel="projects"
          title={values.title || "Untitled project"}
          address={values.slug || "new"}
          status={saved.id ? saved.status : "draft"}
          dirty={dirty}
          savedNote={saved.id ? "saved" : "not saved yet"}
          viewHref={saved.id && published ? `/projects/${saved.slug}` : undefined}
          onSave={save}
          saving={pending}
        />
      }
      toolbar={
        tab === "writeup" ? (
          <MdxToolbar
            writer={writer}
            mode={mode}
            onModeChange={setMode}
            meta={`${words.toLocaleString("en-US")} words`}
          />
        ) : null
      }
      notice={<DraftBanner draft={draft} onRestore={setValues} />}
    >
      <EditorTab value="card">
        <div className="grid min-h-full lg:grid-cols-[minmax(0,1fr)_400px]">
          {/* The live card sits first on a phone, beside the form on a laptop. */}
          <aside className="border-b border-border/70 bg-background px-4 py-5 sm:px-6 lg:order-2 lg:border-b-0 lg:border-l">
            <div className="lg:sticky lg:top-5">
              <p className="mb-3 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
                Live card{" "}
                <span className="tracking-normal normal-case">
                  · as it appears on /projects
                </span>
              </p>
              <div className="pointer-events-none mx-auto max-w-[340px] select-none">
                <ProjectCard project={asProject} />
              </div>
              {values.featured ? (
                <p className="mt-3 flex items-center justify-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                  <Star className="size-3 fill-amber-400 text-amber-400" />
                  featured on the home page
                </p>
              ) : null}
            </div>
          </aside>

          <div className="px-4 sm:px-6 lg:order-1">
            {!saved.id ? (
              <FillFromGithub
                onFill={(repo) => {
                  setValues((v) => ({
                    ...v,
                    title: repo.title,
                    slug: repo.slug,
                    summary: repo.summary || v.summary,
                    github_url: repo.github_url,
                    live_url: repo.live_url || v.live_url,
                    topics: repo.topics.length ? repo.topics : v.topics,
                    tech_stack: repo.languages.length ? repo.languages : v.tech_stack,
                    year: repo.year ?? v.year,
                  }));
                }}
              />
            ) : null}
            <DetailSection title="Card">
              <textarea
                aria-label="Title"
                rows={1}
                value={values.title}
                placeholder="Project title"
                onChange={(e) => {
                  set("title", e.target.value);
                  if (!slugTouched) set("slug", slugify(e.target.value));
                }}
                className="field-sizing-content w-full resize-none bg-transparent font-serif text-[26px] leading-tight font-semibold tracking-tight outline-none placeholder:text-muted-foreground/50"
              />
              <Field label="Summary" aside={<CharCount value={values.summary} max={SUMMARY_MAX} />}>
                <Textarea
                  rows={2}
                  value={values.summary}
                  placeholder="One or two sentences for the card."
                  onChange={(e) => set("summary", e.target.value)}
                  className="min-h-16 resize-none text-sm leading-relaxed md:text-sm"
                />
              </Field>
              <Field
                label="Card image"
                aside="8:3 · 1600 × 600 · empty draws a plate"
              >
                <ImageUploadField
                  value={values.cover_image_url}
                  onChange={(url) => set("cover_image_url", url)}
                  prefix="projects"
                  previewClassName="aspect-[8/3] h-auto w-32"
                />
              </Field>
            </DetailSection>

            <DetailSection title="Tags">
              <Field label="Topics">
                <TagPicker
                  value={values.topics}
                  onChange={(topics) => set("topics", topics)}
                  options={topicOptions}
                  placeholder="Search topics or type a new one"
                />
              </Field>
              <Field label="Technologies">
                <TagPicker
                  value={values.tech_stack}
                  onChange={(tech) => set("tech_stack", tech)}
                  options={tagOptions}
                  placeholder="Search technologies or type a new one"
                />
              </Field>
            </DetailSection>

            <DetailSection title="Links">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="GitHub">
                  <Input
                    value={values.github_url}
                    onChange={(e) => set("github_url", e.target.value)}
                    placeholder="https://github.com/…"
                    className="font-mono text-sm"
                  />
                </Field>
                <Field label="Live site">
                  <Input
                    value={values.live_url}
                    onChange={(e) => set("live_url", e.target.value)}
                    placeholder="https://…"
                    className="font-mono text-sm"
                  />
                </Field>
              </div>
            </DetailSection>
          </div>
        </div>
      </EditorTab>

      <EditorTab value="banner">
        <div className="grid min-h-full lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="admin-grid min-w-0 border-b border-border/70 bg-background px-4 py-5 sm:px-6 lg:border-b-0 lg:border-r">
            <p className="mb-3 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
              Page banner{" "}
              <span className="tracking-normal normal-case">
                · {values.page_image_url ? "page image" : values.cover_image_url ? "falls back to the card image" : "drawn plate"}
              </span>
            </p>
            <div className="mx-auto max-w-3xl overflow-hidden rounded-xl border border-border/70 bg-background">
              <ProjectCover
                project={{
                  ...asProject,
                  cover_image_url: asProject.page_image_url ?? asProject.cover_image_url,
                }}
                sizes="(min-width: 1024px) 760px, 100vw"
                fit="meet"
                className={cn(values.page_image_url ? "aspect-video" : "aspect-[8/3]")}
              />
              <div className="px-5 pt-4 pb-5 sm:px-7 sm:pt-5 sm:pb-6">
                <h2 className="font-serif text-2xl leading-tight font-semibold tracking-tight sm:text-[32px]">
                  {asProject.title}
                </h2>
                {values.description ? (
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                    {values.description}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
          <div className="px-4 sm:px-6">
            <DetailSection title="Banner">
              <Field label="Page image" aside="16:9 · 1920 × 1080">
                <ImageUploadField
                  value={values.page_image_url}
                  onChange={(url) => set("page_image_url", url)}
                  prefix="projects"
                  previewClassName="aspect-video h-auto w-32"
                />
              </Field>
              <p className="-mt-1 text-xs text-muted-foreground">
                Empty uses the card image, or a drawn plate if that is empty too.
              </p>
              <Field label="Description" aside="plain text, under the title">
                <Textarea
                  rows={4}
                  value={values.description}
                  placeholder="Optional. A longer paragraph than the card's summary."
                  onChange={(e) => set("description", e.target.value)}
                  className="min-h-24 resize-none text-sm leading-relaxed md:text-sm"
                />
              </Field>
            </DetailSection>
          </div>
        </div>
      </EditorTab>

      <EditorTab value="writeup" scroll={false}>
        <MdxWriter
          writer={writer}
          mode={mode}
          placeholder="Optional write-up for the project page. Type / at the start of a line to insert a figure or callout."
        />
      </EditorTab>

      <EditorTab value="settings">
        <div className="max-w-2xl px-4 sm:px-6">
          <DetailSection title="Publish">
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
            <Field label="URL">
              <div className="flex items-center overflow-hidden rounded-md border border-input bg-background font-mono text-sm">
                <span className="shrink-0 pl-3 text-muted-foreground">/projects/</span>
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
                  This project is live. Links to the old URL will stop working after you save.
                </span>
              ) : null}
            </Field>
            <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={values.featured}
                  onCheckedChange={(checked) => set("featured", checked)}
                />
                Featured on home page
              </label>
              <Field label="Year">
                <Input
                  type="number"
                  value={values.year ?? ""}
                  placeholder="none"
                  onChange={(e) =>
                    set("year", e.target.value ? Number(e.target.value) : null)
                  }
                  className="w-24 font-mono"
                />
              </Field>
              <Field label="Sort order">
                <Input
                  type="number"
                  value={values.sort_order}
                  onChange={(e) => set("sort_order", Number(e.target.value) || 0)}
                  className="w-20 font-mono"
                />
              </Field>
            </div>
          </DetailSection>

          {values.id ? (
            <DetailSection title="Danger zone">
              <div className="self-start">
                <DeleteButton
                  label="Project"
                  description="The project will be permanently deleted."
                  action={() => deleteProject(values.id!)}
                  redirectTo="/admin/projects"
                />
              </div>
            </DetailSection>
          ) : null}
        </div>
      </EditorTab>
    </EditorShell>
  );
}

/** New projects only: start from a public GitHub repository. */
function FillFromGithub({
  onFill,
}: {
  onFill: (repo: Extract<Awaited<ReturnType<typeof fetchGithubRepo>>, { ok: true }>["repo"]) => void;
}) {
  const [repo, setRepo] = React.useState("");
  const [pending, startTransition] = React.useTransition();
  function fill() {
    startTransition(async () => {
      const result = await fetchGithubRepo(repo);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onFill(result.repo);
      toast.success("Filled from GitHub. Check the summary and tags.");
    });
  }
  return (
    <DetailSection title="Start from a repo" note="optional">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          fill();
        }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-input bg-background px-3">
          <GitHubIcon className="size-4 shrink-0 text-muted-foreground" />
          <input
            aria-label="GitHub repository"
            value={repo}
            onChange={(e) => setRepo(e.target.value)}
            placeholder="glynfinck/repo or a github.com link"
            className="min-w-0 flex-1 bg-transparent py-2 font-mono text-sm outline-none"
          />
        </div>
        <Button type="submit" size="sm" variant="outline" className="h-auto" disabled={pending || !repo.trim()}>
          {pending ? <Spinner /> : null} Fill
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        Takes the name, description, homepage, topics, main languages and the year it started.
      </p>
    </DetailSection>
  );
}
