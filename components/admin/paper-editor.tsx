"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Textarea } from "@/components/ui/textarea";
import { DeleteButton } from "@/components/admin/delete-button";
import {
  DetailSection,
  EditorColumns,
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
import { HighlightsField } from "@/components/admin/highlights-field";
import {
  MdxToolbar,
  MdxWriter,
  useMdxWriter,
  wordCount,
  type WriterMode,
} from "@/components/admin/mdx-writer";
import { TagPicker, type TagOption } from "@/components/admin/tag-picker";
import { PdfUploadField } from "@/components/admin/upload-fields";
import { Highlights } from "@/components/site/highlights";
import {
  deletePaper,
  upsertPaper,
  type PaperInput,
} from "@/lib/actions/admin";
import { slugify } from "@/lib/format";
import { MAX_HIGHLIGHTS } from "@/lib/highlights";

type PaperFormValues = Omit<PaperInput, "id"> & { id?: string };
type Tab = "paper" | "writeup" | "numbers" | "settings";

const TABS: { value: Tab; label: string }[] = [
  { value: "paper", label: "Paper" },
  { value: "writeup", label: "Write-up" },
  { value: "numbers", label: "Numbers & PDF" },
  { value: "settings", label: "Settings" },
];

/**
 * A paper's tabs: the title and abstract, the optional web write-up, the
 * headline numbers and PDF it carries, and publishing.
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
  const [tab, setTab] = useTabParam(TABS.map((t) => t.value), "paper");
  const [mode, setMode] = React.useState<WriterMode>("write");
  const [pending, startTransition] = React.useTransition();

  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const draft = useLocalDraft(`admin-draft:paper:${initial.id ?? "new"}`, values, saved);

  function set<K extends keyof PaperFormValues>(key: K, value: PaperFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  const writer = useMdxWriter({
    value: values.content,
    onChange: (content) => set("content", content),
    imagePrefix: "papers",
  });

  function save() {
    const next = values;
    startTransition(async () => {
      const result = await upsertPaper(next as PaperInput);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSaved(next);
      toast.success("Paper saved");
      if (!next.id && result.id) router.replace(`/admin/research/${result.id}${window.location.search}`);
      else router.refresh();
    });
  }

  useShortcuts({
    s: save,
    "\\": () => setMode((m) => (m === "split" ? "write" : "split")),
  });

  const filled = values.highlights.filter((h) => h.label && h.value);
  const words = wordCount(values.content);

  return (
    <EditorShell
      label="Paper editor"
      tabs={TABS}
      tab={tab}
      onTabChange={setTab}
      header={
        <EditorHeader
          backHref="/admin/research"
          backLabel="research"
          address={values.slug || "new"}
          status={saved.id ? saved.status : "draft"}
          dirty={dirty}
          savedNote={saved.id ? "saved" : "not saved yet"}
          viewHref={saved.id && saved.status === "published" ? `/research/${saved.slug}` : undefined}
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
      <EditorTab value="paper">
        <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-10 sm:px-6">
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
            rows={6}
            value={values.abstract}
            placeholder="Shown on the research card and at the top of the paper page."
            onChange={(e) => set("abstract", e.target.value)}
            className="min-h-32 resize-none font-serif text-base leading-relaxed md:text-[15px]"
          />
        </div>
      </EditorTab>

      <EditorTab value="writeup" scroll={false}>
        <MdxWriter
          writer={writer}
          mode={mode}
          placeholder="Optional. A readable version of the paper for the web page."
        />
      </EditorTab>

      <EditorTab value="numbers">
        <EditorColumns
          side={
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
              />
            </DetailSection>
          }
        >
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
        </EditorColumns>
      </EditorTab>

      <EditorTab value="settings">
        <EditorColumns
          side={
            values.id ? (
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
            ) : null
          }
        >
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
              <div className="flex items-center overflow-hidden rounded-md border border-input bg-background font-mono text-base md:text-sm">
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
        </EditorColumns>
      </EditorTab>
    </EditorShell>
  );
}
