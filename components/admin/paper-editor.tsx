"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { DeleteButton } from "@/components/admin/delete-button";
import {
  DetailSection,
  DraftBanner,
  EditorBar,
  EditorFrame,
  Field,
  Segmented,
  useLocalDraft,
  useShortcuts,
  useUnsavedGuard,
} from "@/components/admin/editor-shell";
import { MdxWriter, type WriterMode } from "@/components/admin/mdx-writer";
import { TagPicker, type TagOption } from "@/components/admin/tag-picker";
import { PdfUploadField } from "@/components/admin/upload-fields";
import { Highlights } from "@/components/site/highlights";
import {
  deletePaper,
  upsertPaper,
  type PaperInput,
} from "@/lib/actions/admin";
import { applyCopies, copiedNote } from "@/lib/external-images";
import { slugify } from "@/lib/format";
import { MAX_HIGHLIGHTS, type Highlight } from "@/lib/highlights";

type PaperFormValues = Omit<PaperInput, "id"> & { id?: string };
type Tab = "paper" | "numbers";

/**
 * Two tabs: the words (title, abstract, web write-up) and everything else a
 * paper carries (headline numbers, the PDF, topics, publishing).
 */
export function PaperEditor({
  initial,
  tagOptions,
  downloads,
}: {
  initial: PaperFormValues;
  tagOptions: TagOption[];
  downloads?: number;
}) {
  const router = useRouter();
  const [values, setValues] = React.useState(initial);
  const [saved, setSaved] = React.useState(initial);
  const [slugTouched, setSlugTouched] = React.useState(Boolean(initial.id));
  const [tab, setTab] = React.useState<Tab>("paper");
  const [mode, setMode] = React.useState<WriterMode>("write");
  const [pending, startTransition] = React.useTransition();

  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const draft = useLocalDraft(`admin-draft:paper:${initial.id ?? "new"}`, values, saved);

  function set<K extends keyof PaperFormValues>(key: K, value: PaperFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  function save() {
    const next = values;
    startTransition(async () => {
      const result = await upsertPaper(next as PaperInput);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      // Outside images were copied into Media: show the Media URLs
      setValues((v) => applyCopies(v, result.copied));
      setSaved(applyCopies(next, result.copied));
      toast.success(`Paper saved${copiedNote(result.copied)}`);
      if (!next.id && result.id) router.replace(`/admin/research/${result.id}`);
      else router.refresh();
    });
  }

  useShortcuts({ s: save });

  const tabs = [
    { value: "paper" as const, label: "Paper" },
    { value: "numbers" as const, label: "Numbers & PDF" },
  ];
  const filled = values.highlights.filter((h) => h.label && h.value);

  return (
    <EditorFrame>
      <EditorBar
        backHref="/admin/research"
        backLabel="research"
        status={saved.id ? saved.status : "draft"}
        dirty={dirty}
        savedNote={saved.id ? "saved" : "not saved yet"}
      >
        <Segmented className="hidden sm:inline-flex" value={tab} onChange={setTab} options={tabs} />
        {saved.id && saved.status === "published" ? (
          <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
            <Link href={`/research/${saved.slug}`} target="_blank">
              <ExternalLink className="size-4" /> Page
            </Link>
          </Button>
        ) : null}
        <Button size="sm" onClick={save} disabled={pending}>
          {pending ? <Spinner /> : null} Save
        </Button>
      </EditorBar>

      <div className="border-b border-border/70 px-4 py-2 sm:hidden">
        <Segmented className="flex w-full [&>button]:flex-1" value={tab} onChange={setTab} options={tabs} />
      </div>

      <DraftBanner draft={draft} onRestore={setValues} />

      {tab === "paper" ? (
        <div className="flex flex-1 flex-col bg-card/40">
          <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-4 sm:px-6">
            <textarea
              aria-label="Title"
              rows={1}
              value={values.title}
              placeholder="Paper title"
              onChange={(e) => {
                set("title", e.target.value);
                if (!slugTouched) set("slug", slugify(e.target.value));
              }}
              className="field-sizing-content w-full resize-none bg-transparent font-serif text-[26px] leading-tight font-semibold tracking-tight outline-none placeholder:text-muted-foreground/50 sm:text-[30px]"
            />
            {filled.length > 0 ? <Highlights items={filled} className="mt-4" /> : null}
            <p className="mt-5 mb-1.5 font-mono text-[11px] text-muted-foreground uppercase">Abstract</p>
            <Textarea
              aria-label="Abstract"
              rows={4}
              value={values.abstract}
              placeholder="Shown on the research card and at the top of the paper page."
              onChange={(e) => set("abstract", e.target.value)}
              className="min-h-24 resize-none font-serif text-[15px] leading-relaxed md:text-[15px]"
            />
          </div>
          <div className="flex items-center justify-between gap-3 border-y border-border/70 px-4 py-2 sm:px-6">
            <span className="font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
              Web write-up <span className="tracking-normal normal-case">· optional MDX</span>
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
            imagePrefix="papers"
            placeholder="Optional. A readable version of the paper for the web page."
          />
        </div>
      ) : (
        <div className="grid flex-1 bg-card/40 lg:grid-cols-2">
          <div className="px-4 sm:px-6 lg:border-r lg:border-border/70">
            <DetailSection
              title="Headline numbers"
              note={`up to ${MAX_HIGHLIGHTS} · on the card and above the abstract`}
            >
              <HighlightsField
                value={values.highlights}
                onChange={(highlights) => set("highlights", highlights)}
              />
              {filled.length > 0 ? (
                <div>
                  <p className="mb-2 font-mono text-[11px] text-muted-foreground uppercase">Preview</p>
                  <Highlights items={filled} size="page" />
                </div>
              ) : null}
            </DetailSection>
            <DetailSection title="Topics">
              <TagPicker
                value={values.topics}
                onChange={(topics) => set("topics", topics)}
                options={tagOptions}
                placeholder="Search topics or type a new one"
              />
            </DetailSection>
          </div>
          <div className="px-4 sm:px-6">
            <DetailSection
              title="PDF"
              note={downloads !== undefined ? `${downloads.toLocaleString("en-US")} downloads` : undefined}
            >
              <PdfUploadField
                path={values.pdf_path}
                sizeBytes={values.pdf_size_bytes}
                onChange={(path, size) => {
                  set("pdf_path", path);
                  set("pdf_size_bytes", size);
                }}
                prefix="papers"
              />
            </DetailSection>
            <DetailSection
              title="Publish"
              note={values.published_at ? `live since ${values.published_at.slice(0, 10)}` : "not published yet"}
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
              <Field label="URL">
                <div className="flex items-center overflow-hidden rounded-md border border-input bg-background font-mono text-sm">
                  <span className="shrink-0 pl-3 text-muted-foreground">/research/</span>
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
            </DetailSection>
            {values.id ? (
              <DetailSection title="Danger zone">
                <div className="self-start">
                  <DeleteButton
                    label="Paper"
                    description="The paper metadata will be permanently deleted (the PDF stays in storage)."
                    action={() => deletePaper(values.id!)}
                    redirectTo="/admin/research"
                  />
                </div>
              </DetailSection>
            ) : null}
          </div>
        </div>
      )}
    </EditorFrame>
  );
}

/**
 * The paper's headline numbers: label, the figure as it should read, and
 * whether it is the one that went against the hypothesis (drawn in amber).
 */
function HighlightsField({
  value,
  onChange,
}: {
  value: Highlight[];
  onChange: (value: Highlight[]) => void;
}) {
  function update(index: number, patch: Partial<Highlight>) {
    onChange(value.map((h, i) => (i === index ? { ...h, ...patch } : h)));
  }

  return (
    <div className="grid gap-2">
      {value.map((highlight, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <Input
            value={highlight.label}
            placeholder="Break-even fee"
            className="w-full sm:flex-1"
            onChange={(e) => update(i, { label: e.target.value })}
          />
          <Input
            value={highlight.value}
            placeholder="14.3 bps"
            className="flex-1 font-mono sm:w-32 sm:flex-none"
            onChange={(e) => update(i, { value: e.target.value })}
          />
          <Select
            value={highlight.tone}
            onValueChange={(tone) =>
              update(i, { tone: tone as Highlight["tone"] })
            }
          >
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="neutral">Neutral</SelectItem>
              <SelectItem value="negative">Negative</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Remove number"
            className="shrink-0"
            onClick={() => onChange(value.filter((_, j) => j !== i))}
          >
            <X className="size-4" />
          </Button>
        </div>
      ))}
      {value.length < MAX_HIGHLIGHTS ? (
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              onChange([...value, { label: "", value: "", tone: "neutral" }])
            }
          >
            <Plus className="size-4" /> Add number
          </Button>
        </div>
      ) : null}
    </div>
  );
}
