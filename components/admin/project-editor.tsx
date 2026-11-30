"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Star } from "lucide-react";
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
  EditorBar,
  Field,
  EditorFrame,
  Segmented,
  useLocalDraft,
  useShortcuts,
  useUnsavedGuard,
} from "@/components/admin/editor-shell";
import { MdxWriter, type WriterMode } from "@/components/admin/mdx-writer";
import { TagPicker, type TagOption } from "@/components/admin/tag-picker";
import { ImageUploadField } from "@/components/admin/upload-fields";
import { ProjectCard } from "@/components/site/project-card";
import { ProjectCover } from "@/components/site/project-cover";
import {
  deleteProject,
  upsertProject,
  type ProjectInput,
} from "@/lib/actions/admin";
import { applyCopies, copiedNote } from "@/lib/external-images";
import { fetchGithubRepo } from "@/lib/actions/github-repo";
import type { Project } from "@/lib/data/projects";
import { slugify } from "@/lib/format";
import { cn } from "@/lib/utils";

type ProjectFormValues = Omit<ProjectInput, "id"> & { id?: string };
type Tab = "card" | "page";

const SUMMARY_MAX = 200;

/**
 * A project shows up twice on the site: as a card on lists and the home page,
 * and as its own page. The editor has one tab for each, and each tab shows
 * what you're editing as the site draws it.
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
  const [tab, setTab] = React.useState<Tab>("card");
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

  function save() {
    const next = values;
    startTransition(async () => {
      const result = await upsertProject(next as ProjectInput);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      // Outside images were copied into Media: show the Media URLs
      setValues((v) => applyCopies(v, result.copied));
      setSaved(applyCopies(next, result.copied));
      toast.success(`Project saved${copiedNote(result.copied)}`);
      if (!next.id && result.id) router.replace(`/admin/projects/${result.id}`);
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

  return (
    <EditorFrame>
      <EditorBar
        backHref="/admin/projects"
        backLabel="projects"
        status={saved.id ? saved.status : "draft"}
        dirty={dirty}
        savedNote={saved.id ? "saved" : "not saved yet"}
      >
        <Segmented
          className="hidden sm:inline-flex"
          value={tab}
          onChange={setTab}
          options={[
            { value: "card", label: "Card" },
            { value: "page", label: "Page" },
          ]}
        />
        {saved.id && published ? (
          <Button
            asChild
            variant="outline"
            size="sm"
            className="hidden sm:inline-flex"
          >
            <Link href={`/projects/${saved.slug}`} target="_blank">
              <ExternalLink className="size-4" /> Page
            </Link>
          </Button>
        ) : null}
        <Button size="sm" onClick={save} disabled={pending}>
          {pending ? <Spinner /> : null} Save
        </Button>
      </EditorBar>

      <div className="border-b border-border/70 px-4 py-2 sm:hidden">
        <Segmented
          className="flex w-full [&>button]:flex-1"
          value={tab}
          onChange={setTab}
          options={[
            { value: "card", label: "Card" },
            { value: "page", label: "Page" },
          ]}
        />
      </div>

      <DraftBanner draft={draft} onRestore={setValues} />

      {tab === "card" ? (
        <div className="grid flex-1 bg-card/40 lg:grid-cols-[minmax(0,1fr)_400px]">
          {/* The live card sits first on a phone, beside the form on a laptop. */}
          <aside className="border-b border-border/70 px-4 py-5 sm:px-6 lg:order-2 lg:border-b-0 lg:border-l">
            <div className="lg:sticky lg:top-20">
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
        </div>
      ) : (
        <div className="flex flex-1 flex-col bg-card/40">
          <div className="grid gap-5 border-b border-border/70 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0">
              <p className="mb-3 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
                Page banner{" "}
                <span className="tracking-normal normal-case">
                  · {values.page_image_url ? "page image" : values.cover_image_url ? "falls back to the card image" : "drawn plate"}
                </span>
              </p>
              <ProjectCover
                project={{
                  ...asProject,
                  cover_image_url: asProject.page_image_url ?? asProject.cover_image_url,
                }}
                sizes="(min-width: 1024px) 700px, 100vw"
                fit="meet"
                className={cn(
                  "rounded-lg border border-border/60",
                  values.page_image_url ? "aspect-video" : "aspect-[8/3]",
                )}
              />
            </div>
            <div className="grid content-start gap-4">
              <Field label="Page image" aside="16:9 · 1920 × 1080">
                <ImageUploadField
                  value={values.page_image_url}
                  onChange={(url) => set("page_image_url", url)}
                  prefix="projects"
                  previewClassName="aspect-video h-auto w-32"
                />
              </Field>
              <Field label="Description" aside="plain text, under the title">
                <Textarea
                  rows={3}
                  value={values.description}
                  placeholder="Optional. A longer paragraph than the card's summary."
                  onChange={(e) => set("description", e.target.value)}
                  className="min-h-20 resize-none text-sm leading-relaxed md:text-sm"
                />
              </Field>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-2 sm:px-6">
            <span className="font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
              Write-up <span className="tracking-normal normal-case">· MDX</span>
            </span>
            <Segmented
              className="hidden lg:inline-flex"
              value={mode}
              onChange={setMode}
              options={[
                { value: "write", label: "Write" },
                { value: "split", label: "Split" },
                { value: "preview", label: "Preview" },
              ]}
            />
            <Segmented
              className="lg:hidden"
              value={mode === "split" ? "write" : mode}
              onChange={setMode}
              options={[
                { value: "write", label: "Write" },
                { value: "preview", label: "Preview" },
              ]}
            />
          </div>
          <MdxWriter
            className="flex-1"
            value={values.content}
            onChange={(content) => set("content", content)}
            mode={mode}
            imagePrefix="projects"
            placeholder="Optional write-up for the project page. Type / at the start of a line to insert a figure or callout."
          />
        </div>
      )}
    </EditorFrame>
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
