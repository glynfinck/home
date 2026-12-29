"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, FileText, Plus, X } from "lucide-react";
import { toast } from "sonner";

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
  LivePreview,
  Segmented,
  useLocalDraft,
  useShortcuts,
  useTabParam,
  useUnsavedGuard,
} from "@/components/admin/editor-shell";
import { ExperienceKindDialog } from "@/components/admin/experience-kind-dialog";
import { HighlightsField } from "@/components/admin/highlights-field";
import { TagPicker, type TagOption } from "@/components/admin/tag-picker";
import { BranchRows } from "@/components/site/experience/branch-rows";
import { Tick } from "@/components/site/experience/proof";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { deleteExperience, upsertExperience, type ExperienceInput } from "@/lib/actions/admin";
import type { AdminExperiencePages } from "@/lib/data/admin";
import {
  STORY_WORDS,
  experienceDateSchema,
  hiddenBy,
  isExternal,
  proofOf,
  storyParts,
  storyWords,
  toRow,
  type ExperienceKind,
  type ExperienceRecord,
  type StoryPart,
} from "@/lib/experience";
import { arrange } from "@/lib/experience-graph";
import { slugify } from "@/lib/format";
import type { TagIconMap } from "@/lib/tag-icons";
import { cn } from "@/lib/utils";

type FormValues = ExperienceInput;
type Tab = "record" | "settings";

const TABS: { value: Tab; label: string }[] = [
  { value: "record", label: "Record" },
  { value: "settings", label: "Settings" },
];

const SUMMARY_MAX = 90;
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** The three sorts of page a record can point at, and the field each one fills. */
const PAGE_FIELDS = { projects: "project_id", papers: "paper_id", posts: "post_id" } as const;
type PageSort = keyof typeof PAGE_FIELDS;
const PAGE_NAMES: Record<PageSort, { one: string; many: string }> = {
  projects: { one: "project", many: "Projects" },
  papers: { one: "paper", many: "Papers" },
  posts: { one: "post", many: "Posts" },
};
const PAGE_SORTS = Object.keys(PAGE_FIELDS) as PageSort[];

/**
 * An experience record: the fields on one side and, on the other, the real
 * row with the rows above and below it, so a change to the date, the kind or
 * the job shows where the record moves to.
 */
export function ExperienceEditor({
  initial,
  records,
  kinds: savedKinds,
  pages,
  tagOptions,
  topicOptions,
  tagIcons,
}: {
  initial: FormValues;
  /** Every record, this one included. */
  records: ExperienceRecord[];
  kinds: ExperienceKind[];
  pages: AdminExperiencePages;
  tagOptions: TagOption[];
  topicOptions: TagOption[];
  tagIcons: TagIconMap;
}) {
  const router = useRouter();
  const [values, setValues] = React.useState(initial);
  const [saved, setSaved] = React.useState(initial);
  const [slugTouched, setSlugTouched] = React.useState(Boolean(initial.id));
  const [tab, setTab] = useTabParam(TABS.map((t) => t.value), "record");
  const [pending, startTransition] = React.useTransition();
  const [newKind, setNewKind] = React.useState(false);
  // A kind added from here is usable at once, before the page's own list has it.
  const [added, setAdded] = React.useState<ExperienceKind[]>([]);
  const kinds = [...savedKinds, ...added.filter((a) => !savedKinds.some((k) => k.slug === a.slug))];

  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const draft = useLocalDraft(`admin-draft:experience:${initial.id ?? "new"}`, values, saved);

  function set<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  function save() {
    const next = values;
    startTransition(async () => {
      const result = await upsertExperience(next);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSaved(next);
      toast.success("Record saved");
      if (!next.id && result.id) {
        router.replace(`/admin/experience/${result.id}${window.location.search}`);
      } else {
        router.refresh();
      }
    });
  }
  useShortcuts({ s: save });

  const kind = kinds.find((k) => k.slug === values.kind);
  const parts = storyParts(kind, values.story);
  const words = storyWords(values.story);

  // The record as the site would read it, from what is typed so far.
  const live: ExperienceRecord = {
    ...values,
    id: values.id ?? "new",
    slug: values.slug || "new",
    title: values.title || "Untitled record",
    summary: values.summary || "One line that says what it was.",
    organisation: values.organisation || null,
    // A half-typed year keeps the last good date, so the row doesn't jump about.
    date: experienceDateSchema.safeParse(values.date).success ? values.date : saved.date,
    ended:
      kind?.career && experienceDateSchema.safeParse(values.ended).success ? values.ended : null,
    updated_at: "",
    project: pages.projects.find((p) => p.id === values.project_id) ?? null,
    paper: pages.papers.find((p) => p.id === values.paper_id) ?? null,
    post: pages.posts.find((p) => p.id === values.post_id) ?? null,
  };
  const others = records.filter((r) => r.id !== live.id);
  const all = arrange(
    [...others.filter((r) => r.status !== "archived"), live].map((r) => toRow(r, kinds)),
  );
  const at = all.findIndex((p) => p.rec.id === live.id);
  const near = all.slice(Math.max(0, at - 1), at + 2);
  const parent = others.find((r) => r.id === values.parent_id);
  const proof = proofOf(live);
  const hidden = values.status === "published" ? hiddenBy(live, others) : null;

  // What it can sit under: the career line, plus wherever it already is.
  const jobs = arrange(
    others
      .filter((r) => r.status !== "archived" || r.id === values.parent_id)
      .map((r) => toRow(r, kinds)),
  )
    .filter((p) => p.lane === 0 || p.rec.id === values.parent_id)
    .map((p) => p.rec);

  function setPart(key: string, patch: Partial<StoryPart>) {
    setValues((v) => {
      const old = v.story.find((s) => s.part === key);
      const next = { part: key, text: "", changes: [], ...old, ...patch };
      const empty = !next.text && next.changes.every((c) => !c.before && !c.after) && next.changes.length < 2;
      return {
        ...v,
        story: old
          ? v.story.flatMap((s) => (s.part !== key ? [s] : empty ? [] : [next]))
          : empty
            ? v.story
            : [...v.story, next],
      };
    });
  }

  return (
    <EditorShell
      label="Experience editor"
      tabs={TABS}
      tab={tab}
      onTabChange={setTab}
      header={
        <EditorHeader
          backHref="/admin/experience"
          backLabel="experience"
          address={values.slug || "new"}
          viewHref={
            saved.id && saved.status === "published" && !hidden ? `/experience#${saved.slug}` : undefined
          }
          status={saved.id ? saved.status : "draft"}
          dirty={dirty}
          savedNote={saved.id ? "saved" : "not saved yet"}
          onSave={save}
          saving={pending}
        />
      }
      notice={<DraftBanner draft={draft} onRestore={setValues} />}
    >
      <EditorTab value="record">
        <EditorColumns
          sideFirst
          sideClassName="bg-background"
          side={
            <LivePreview
              label="Live row"
              note={whereItSits(all[at]?.lane, parent?.title, all, at)}
              className="max-w-2xl"
            >
              <PreviewRows rows={near} all={all} open={live.id} tagIcons={tagIcons} />
            </LivePreview>
          }
        >
          {!saved.id ? (
            <DetailSection title="Start from" note="optional">
              <PagePicker
                pages={pages}
                placeholder="A project, paper or post you already have"
                label="Start from"
                onPick={(sort, id) => {
                  const start = startFrom(pages, sort, id);
                  setValues((v) => ({
                    ...v,
                    ...start,
                    kind: kinds.some((k) => k.slug === start.kind) ? start.kind! : v.kind,
                    slug: slugTouched ? v.slug : slugify(start.title),
                  }));
                  toast.success("Filled in. Check the line and the date.");
                }}
              />
              <p className="text-xs text-muted-foreground">
                Fills in the title, the line and the date, and borrows that page&apos;s links and technologies.
              </p>
            </DetailSection>
          ) : null}

          <DetailSection title="What it is">
            <textarea
              aria-label="Title"
              rows={1}
              value={values.title}
              placeholder="What would you call it?"
              onChange={(e) => {
                const title = e.target.value;
                setValues((v) => ({ ...v, title, ...(slugTouched ? {} : { slug: slugify(title) }) }));
              }}
              className="field-sizing-content w-full resize-none bg-transparent text-xl leading-snug font-semibold tracking-tight outline-none placeholder:text-muted-foreground/50"
            />
            <Field label="One line" aside={<CharCount value={values.summary} max={SUMMARY_MAX} />}>
              <Input
                value={values.summary}
                placeholder="What was it, or what changed because of it?"
                onChange={(e) => set("summary", e.target.value)}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Kind">
                <Select
                  value={values.kind}
                  onValueChange={(next) => (next === "+" ? setNewKind(true) : set("kind", next))}
                >
                  <SelectTrigger className="w-full" aria-label="Kind">
                    <SelectValue placeholder="Pick a kind" />
                  </SelectTrigger>
                  <SelectContent>
                    {kinds.map((k) => (
                      <SelectItem key={k.slug} value={k.slug}>
                        {k.name}
                      </SelectItem>
                    ))}
                    <SelectSeparator />
                    <SelectItem value="+">
                      <Plus /> New kind
                    </SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Under">
                <Select
                  value={values.parent_id ?? "none"}
                  onValueChange={(next) => set("parent_id", next === "none" ? null : next)}
                >
                  <SelectTrigger className="w-full" aria-label="Under">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">
                      {kind?.career ? "Nothing, it's on the career line" : "Nothing, in my own time"}
                    </SelectItem>
                    {jobs.map((job) => (
                      <SelectItem key={job.id} value={job.id}>
                        {job.title}
                        {job.organisation ? `, ${job.organisation}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={kind?.career ? "Started" : "Finished"}>
                <DateField
                  label={kind?.career ? "Started" : "Finished"}
                  value={values.date}
                  onChange={(date) => set("date", date)}
                />
              </Field>
              {kind?.career ? (
                <Field label="Ended" aside="optional">
                  <DateField
                    label="Ended"
                    value={values.ended ?? ""}
                    onChange={(ended) => set("ended", ended || null)}
                  />
                </Field>
              ) : null}
              <Field label="Where" aside="optional">
                <Input
                  value={values.organisation}
                  placeholder="Company or school"
                  onChange={(e) => set("organisation", e.target.value)}
                />
              </Field>
              {kind?.career ? null : (
                <Field label="Team size" aside="you included">
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={values.team_size ?? ""}
                    placeholder="not said"
                    onChange={(e) => set("team_size", e.target.value ? Number(e.target.value) : null)}
                    className="font-mono"
                  />
                </Field>
              )}
            </div>
          </DetailSection>

          <DetailSection
            title="The story"
            note={
              <span
                className={cn(
                  "font-mono text-[11px] tabular-nums",
                  words > STORY_WORDS && "text-amber-600 dark:text-amber-400",
                )}
              >
                {words} / {STORY_WORDS} words
              </span>
            }
          >
            {parts.map((part) => (
              <Field
                key={part.key}
                label={part.label}
                aside={
                  part.extra
                    ? `not a part of ${kind ? `“${kind.name}”` : "this kind"}`
                    : part.type === "change"
                      ? "before and after"
                      : null
                }
              >
                <div className="flex flex-col gap-2">
                  {part.type === "change" ? (
                    <ChangesField
                      label={part.label}
                      value={part.changes}
                      onChange={(changes) => setPart(part.key, { changes })}
                    />
                  ) : null}
                  <Textarea
                    aria-label={part.label}
                    rows={2}
                    value={part.text}
                    placeholder={part.type === "change" ? "Or say it in words" : undefined}
                    onChange={(e) => setPart(part.key, { text: e.target.value })}
                    className="min-h-16 resize-none leading-relaxed"
                  />
                </div>
              </Field>
            ))}
            <p className="text-xs text-muted-foreground">
              Leave a part empty and the site skips it.
              {words > STORY_WORDS ? " A story this long reads better as a post or a project it links to." : ""}
            </p>
          </DetailSection>

          <DetailSection title="In numbers" note="optional, up to four">
            <HighlightsField
              value={values.highlights}
              onChange={(highlights) => set("highlights", highlights)}
            />
          </DetailSection>

          <DetailSection
            title="Proof"
            note={
              <span className="flex items-center gap-2">
                <Tick on={proof.links.length > 0} />
                {proof.links.length > 0 ? "checkable" : "own account"}
              </span>
            }
          >
            {PAGE_SORTS.map((sort) => {
              const page = pages[sort].find((p) => p.id === values[PAGE_FIELDS[sort]]);
              return page ? (
                <LinkedPageRow
                  key={sort}
                  title={page.title}
                  note={linkedNote(sort, page)}
                  onRemove={() => set(PAGE_FIELDS[sort], null)}
                />
              ) : null;
            })}
            {values.links.map((link, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input
                  aria-label={`What link ${i + 1} is`}
                  value={link.label}
                  placeholder="results"
                  onChange={(e) =>
                    set("links", values.links.map((l, j) => (j === i ? { ...l, label: e.target.value } : l)))
                  }
                  className="w-28 shrink-0 sm:w-36"
                />
                <Input
                  aria-label={`Address of link ${i + 1}`}
                  type="url"
                  value={link.url}
                  placeholder="https://…"
                  onChange={(e) =>
                    set("links", values.links.map((l, j) => (j === i ? { ...l, url: e.target.value } : l)))
                  }
                  className="min-w-0 flex-1 font-mono"
                />
                {isExternal(link.url) ? (
                  <Button asChild size="icon-sm" variant="ghost" className="max-sm:hidden">
                    <a href={link.url} target="_blank" rel="noreferrer" aria-label={`Open link ${i + 1}`}>
                      <ExternalLink />
                    </a>
                  </Button>
                ) : null}
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove link ${i + 1}`}
                  onClick={() => set("links", values.links.filter((_, j) => j !== i))}
                >
                  <X />
                </Button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => set("links", [...values.links, { label: "", url: "" }])}
              >
                <Plus /> Add a link
              </Button>
              <PagePicker
                pages={pages}
                placeholder="Link a page on the site"
                label="Link a page on the site"
                size="sm"
                onPick={(sort, id) => set(PAGE_FIELDS[sort], id)}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              A link counts when anyone can open it and it isn&apos;t on this site. Your own posts add detail but
              aren&apos;t proof.
            </p>
          </DetailSection>

          <DetailSection title="Finding it" note="search, filters and the chat">
            <Field
              label="Technologies"
              aside={
                values.tech_stack.length === 0 && live.project?.tech_stack.length
                  ? `empty uses ${live.project.title}'s`
                  : null
              }
            >
              <TagPicker
                value={values.tech_stack}
                onChange={(stack) => set("tech_stack", stack)}
                options={tagOptions}
                placeholder="Search technologies or type a new one"
              />
            </Field>
            <Field label="Topics">
              <TagPicker
                value={values.topics}
                onChange={(topics) => set("topics", topics)}
                options={topicOptions}
                placeholder="Search topics or type a new one"
              />
            </Field>
            <Field label="Other words people might use" aside="only the chat sees these">
              <TagPicker
                value={values.keywords}
                onChange={(keywords) => set("keywords", keywords)}
                options={[]}
                placeholder="Type a word and press Enter"
              />
            </Field>
          </DetailSection>
        </EditorColumns>
      </EditorTab>

      <EditorTab value="settings">
        <EditorColumns
          side={
            values.id ? (
              <DetailSection title="Danger zone">
                <div className="self-start">
                  <DeleteButton
                    label="Record"
                    description="The record and its proof links will be permanently deleted."
                    action={() => deleteExperience(values.id!)}
                    redirectTo="/admin/experience"
                  />
                </div>
              </DetailSection>
            ) : null
          }
        >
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
            {hidden ? (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                It stays off the site until “{hidden.title}”, which it sits under, is published too.
              </p>
            ) : null}
            <Field label="Address">
              <div className="flex items-center overflow-hidden rounded-md border border-input bg-background font-mono text-base md:text-sm">
                <span className="shrink-0 pl-3 text-muted-foreground">/experience#</span>
                <input
                  aria-label="Address"
                  value={values.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    set("slug", slugify(e.target.value) || e.target.value);
                  }}
                  className="min-w-0 flex-1 bg-transparent py-2 pr-3 outline-none"
                />
              </div>
              {saved.status === "published" && values.slug !== saved.slug ? (
                <span className="text-xs text-amber-700 dark:text-amber-300">
                  This record is live. Links to the old address will stop working after you save.
                </span>
              ) : null}
            </Field>
          </DetailSection>
        </EditorColumns>
      </EditorTab>

      <ExperienceKindDialog
        open={newKind}
        onOpenChange={setNewKind}
        onSaved={(next) => {
          setAdded((list) => [...list, next]);
          set("kind", next.slug);
          router.refresh();
        }}
      />
    </EditorShell>
  );
}

/** Where the row lands, in words, beside the preview's label. */
function whereItSits(
  lane: 0 | 1 | 2 | undefined,
  parent: string | undefined,
  all: { rec: { title: string }; lane: number }[],
  at: number,
) {
  if (lane === undefined) return "hidden, because what it sits under is archived";
  if (lane === 0) return "on the career line";
  if (lane === 1) return `built there, above ${parent}`;
  const job = all.slice(at + 1).find((p) => p.lane === 0)?.rec.title;
  return job ? `own time, above ${job}` : "own time, before the first job or degree";
}

/**
 * The rows, with this record's own open beside the fields on a laptop. On a
 * phone, where they sit above the fields, it starts closed to leave room.
 */
function PreviewRows({
  open,
  ...rows
}: Pick<React.ComponentProps<typeof BranchRows>, "rows" | "all" | "tagIcons"> & { open: string }) {
  const wide = React.useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia("(min-width: 1024px)");
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false,
  );
  return <BranchRows key={String(wide)} {...rows} open={wide ? open : undefined} preview />;
}

/** A month, or none when it isn't known, and a year: `2026-07` or `2026`. */
function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [year = "", month = ""] = value.split("-");
  const join = (y: string, m: string) => (m ? `${y}-${m}` : y);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2">
      <Select
        value={month || "none"}
        onValueChange={(next) => onChange(join(year, next === "none" ? "" : next))}
      >
        <SelectTrigger className="w-full" aria-label={`${label}: month`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">No month</SelectItem>
          {MONTHS.map((name, i) => (
            <SelectItem key={name} value={String(i + 1).padStart(2, "0")}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        aria-label={`${label}: year`}
        inputMode="numeric"
        maxLength={4}
        value={year}
        placeholder="year"
        onChange={(e) => {
          const typed = e.target.value.replace(/\D/g, "");
          // Clearing the year clears the date; a month alone means nothing.
          onChange(typed ? join(typed, month) : "");
        }}
        className="font-mono"
      />
    </div>
  );
}

/** The before-and-after pairs of one part, typed straight into the diff the site draws. */
function ChangesField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: StoryPart["changes"];
  onChange: (value: StoryPart["changes"]) => void;
}) {
  const rows = value.length > 0 ? value : [{ before: "", after: "" }];
  return (
    <div className="flex flex-col gap-2">
      {rows.map((change, i) => (
        <div key={i} className="flex items-center gap-1">
          <div className="min-w-0 flex-1 overflow-hidden rounded-md border border-input font-mono text-base md:text-sm">
            {(["before", "after"] as const).map((side) => (
              <label
                key={side}
                className={cn(
                  "flex items-center gap-3 px-3 focus-within:ring-2 focus-within:ring-ring focus-within:ring-inset",
                  side === "before" ? "bg-red-500/10 text-red-700 dark:text-red-300" : "bg-brand/10 text-brand",
                )}
              >
                <span aria-hidden>{side === "before" ? "-" : "+"}</span>
                <input
                  aria-label={`${label}, ${side}`}
                  value={change[side]}
                  maxLength={120}
                  placeholder={side === "before" ? "how it was" : "how it is now"}
                  onChange={(e) =>
                    onChange(rows.map((c, j) => (j === i ? { ...c, [side]: e.target.value } : c)))
                  }
                  className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-current/60"
                />
              </label>
            ))}
          </div>
          {rows.length > 1 ? (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Remove change ${i + 1}`}
              onClick={() => onChange(rows.filter((_, j) => j !== i))}
            >
              <X />
            </Button>
          ) : null}
        </div>
      ))}
      {rows.length < 5 ? (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() => onChange([...rows, { before: "", after: "" }])}
        >
          <Plus /> Another change
        </Button>
      ) : null}
    </div>
  );
}

/** Picks one project, paper or post. It holds no value: each pick is handed over and the box resets. */
function PagePicker({
  pages,
  placeholder,
  label,
  size,
  onPick,
}: {
  pages: AdminExperiencePages;
  placeholder: string;
  label: string;
  size?: "sm";
  onPick: (sort: PageSort, id: string) => void;
}) {
  return (
    <Select
      value=""
      onValueChange={(next) => {
        const [sort, id] = next.split(":");
        if (id) onPick(sort as PageSort, id);
      }}
    >
      <SelectTrigger size={size} className={size === "sm" ? "w-fit" : "w-full"} aria-label={label}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {PAGE_SORTS.filter((sort) => pages[sort].length > 0).map((sort) => (
          <SelectGroup key={sort}>
            <SelectLabel>{PAGE_NAMES[sort].many}</SelectLabel>
            {pages[sort].map((page) => (
              <SelectItem key={page.id} value={`${sort}:${page.id}`}>
                {page.title}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

function LinkedPageRow({
  title,
  note,
  onRemove,
}: {
  title: string;
  note: string;
  onRemove: () => void;
}) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-input py-1 pr-1 pl-3 text-sm">
      <FileText aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{title}</span>
        <span className="block text-xs text-muted-foreground">{note}</span>
      </span>
      <Button size="icon-sm" variant="ghost" aria-label={`Remove ${title}`} onClick={onRemove}>
        <X />
      </Button>
    </div>
  );
}

/** What a linked page lends the record, in words. */
function linkedNote(
  sort: PageSort,
  page: { status: string; live_url?: string | null; github_url?: string | null },
): string {
  const { one } = PAGE_NAMES[sort];
  if (page.status !== "published") return `Your ${one}, not published, so the site leaves it out for now`;
  if (sort === "posts") return "Your own post, so it adds detail but isn't proof";
  if (sort === "papers") return "Your paper, which counts as proof";
  const lent = [page.live_url ? "live" : "", page.github_url ? "code" : ""].filter(Boolean).join(" and ");
  return lent ? `Your project, which lends its ${lent} link` : "Your project. It has no live or code link to lend";
}

/** What a new record takes from a page that already tells it. */
function startFrom(
  pages: AdminExperiencePages,
  sort: PageSort,
  id: string,
): Partial<FormValues> & { title: string } {
  const month = (iso: string | null) => (iso ? { date: iso.slice(0, 7) } : {});
  if (sort === "projects") {
    const p = pages.projects.find((x) => x.id === id)!;
    return {
      title: p.title,
      summary: p.summary,
      kind: "project",
      project_id: id,
      ...(p.year ? { date: String(p.year) } : {}),
    };
  }
  if (sort === "papers") {
    const p = pages.papers.find((x) => x.id === id)!;
    return { title: p.title, kind: "research", paper_id: id, ...month(p.published_at) };
  }
  const p = pages.posts.find((x) => x.id === id)!;
  return { title: p.title, summary: p.excerpt ?? "", post_id: id, ...month(p.published_at) };
}
