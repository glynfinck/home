"use client";

import * as React from "react";
import { toast } from "sonner";

import { Spinner } from "@/components/ui/spinner";
import {
  MEDIA_IMAGE_ACCEPT,
  altFromFileName,
  uploadToMediaBucket,
} from "@/lib/media";
import { cn } from "@/lib/utils";

export type WriterMode = "write" | "split" | "preview";
type Option = { slug: string; title: string };

/**
 * Compiles a draft through /admin/mdx-preview (the public pages' pipeline),
 * debounced, while `enabled`. Shared by the writer and the plain MdxField.
 */
export function useMdxPreview(value: string, enabled: boolean) {
  const [html, setHtml] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      if (!value.trim()) {
        setHtml("");
        setError(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const res = await fetch("/admin/mdx-preview", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ source: value }),
          signal: controller.signal,
        });
        const data = (await res.json()) as { html?: string; error?: string };
        if (res.ok && typeof data.html === "string") {
          setHtml(data.html);
          setError(null);
        } else {
          setError(data.error ?? "Preview failed");
        }
      } catch {
        if (!controller.signal.aborted) setError("Preview failed");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 450);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [enabled, value]);

  return { html, error, loading };
}

export function MdxPreviewPane({
  value,
  enabled = true,
  className,
  header,
}: {
  value: string;
  enabled?: boolean;
  className?: string;
  header?: React.ReactNode;
}) {
  const { html, error, loading } = useMdxPreview(value, enabled);
  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-4 flex items-center justify-between font-mono text-[11px] text-brand">
        <span># preview · same renderer as the site</span>
        {loading ? <Spinner className="size-3.5" /> : null}
      </div>
      {header}
      {error ? (
        <p className="font-mono text-xs leading-relaxed text-destructive">{error}</p>
      ) : html ? (
        <div className="prose-article" dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>
      )}
    </div>
  );
}

export function wordCount(source: string) {
  const words = source
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<[^>]+>/g, " ")
    .match(/[A-Za-z0-9’'-]+/g);
  return words ? words.length : 0;
}

/**
 * The writing surface: a formatting toolbar, an insert menu for the site's
 * MDX blocks (also opened by typing `/` at the start of a line), the MDX
 * source, and the live preview beside or instead of it.
 */
export function MdxWriter({
  value,
  onChange,
  mode,
  charts = [],
  papers = [],
  imagePrefix = "mdx",
  placeholder,
  previewHeader,
  className,
  sourceClassName,
}: {
  value: string;
  onChange: (value: string) => void;
  mode: WriterMode;
  charts?: Option[];
  papers?: Option[];
  imagePrefix?: string;
  placeholder?: string;
  previewHeader?: React.ReactNode;
  className?: string;
  sourceClassName?: string;
}) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = React.useState(false);
  const [menu, setMenu] = React.useState<null | "root" | "chart" | "paper">(null);
  const [slashAt, setSlashAt] = React.useState<number | null>(null);

  /** Replace the selection (or the pending `/`) and put the caret after. */
  function replace(build: (selected: string) => { text: string; caret?: number }, block = false) {
    const el = ref.current;
    let start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    if (slashAt !== null) start = slashAt;
    const selected = value.slice(slashAt !== null ? end : start, end);
    const before = value.slice(0, start);
    const after = value.slice(end);
    const { text, caret } = build(selected);
    let lead = "";
    let trail = "";
    if (block) {
      lead = !before || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
      trail = !after || after.startsWith("\n") ? "\n" : "\n\n";
    }
    const inserted = lead + text + trail;
    onChange(before + inserted + after);
    setSlashAt(null);
    setMenu(null);
    requestAnimationFrame(() => {
      const node = ref.current;
      if (!node) return;
      const pos = before.length + lead.length + (caret ?? text.length);
      node.focus();
      node.setSelectionRange(pos, pos);
    });
  }

  const wrap = (left: string, right = left, fallback = "text") =>
    replace((s) => ({ text: `${left}${s || fallback}${right}`, caret: left.length + (s || fallback).length }));
  const linePrefix = (prefix: string) =>
    replace((s) => ({ text: `${prefix}${s || "Heading"}` }), true);

  async function insertImage(file: File) {
    setUploading(true);
    try {
      const url = await uploadToMediaBucket(file, imagePrefix);
      replace(() => ({ text: `<Figure src="${url}" alt="${altFromFileName(file.name)}" />` }), true);
    } catch (error) {
      toast.error("Upload failed", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setUploading(false);
    }
  }

  const tool = "rounded px-2 py-1 transition-colors duration-150 hover:bg-accent hover:text-foreground";
  const showSource = mode !== "preview";
  const showPreview = mode !== "write";

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      {showSource ? (
        <div className="relative flex shrink-0 flex-wrap items-center gap-0.5 border-y border-border/70 bg-card px-2 py-1 font-mono text-xs text-muted-foreground">
          <button type="button" className={tool} onClick={() => linePrefix("## ")}>H2</button>
          <button type="button" className={tool} onClick={() => linePrefix("### ")}>H3</button>
          <span aria-hidden className="mx-1 h-4 w-px bg-border" />
          <button type="button" className={cn(tool, "font-bold")} onClick={() => wrap("**")} aria-label="Bold">B</button>
          <button type="button" className={cn(tool, "italic")} onClick={() => wrap("_")} aria-label="Italic">I</button>
          <button type="button" className={tool} onClick={() => wrap("[", "](https://)", "link")}>link</button>
          <button type="button" className={tool} onClick={() => wrap("`")}>code</button>
          <button type="button" className={tool} onClick={() => wrap("$", "$", "x")}>∑</button>
          <span aria-hidden className="mx-1 h-4 w-px bg-border" />
          <button type="button" className={cn(tool, "text-brand")} onClick={() => setMenu(menu ? null : "root")} aria-expanded={menu !== null}>
            + insert
          </button>
          <span className="ml-auto hidden px-2 opacity-70 lg:inline">type / at the start of a line</span>
          {menu ? (
            <InsertMenu
              view={menu}
              setView={setMenu}
              charts={charts}
              papers={papers}
              uploading={uploading}
              onClose={() => {
                setMenu(null);
                setSlashAt(null);
              }}
              onPick={(kind, slug) => {
                if (kind === "figure") {
                  fileRef.current?.click();
                  return;
                }
                const text =
                  kind === "chart"
                    ? `<Chart slug="${slug}" />`
                    : kind === "paper"
                      ? `<PaperCard slug="${slug}" />`
                      : kind === "callout"
                        ? `<Callout type="info">\n  Note\n</Callout>`
                        : `$$\nx\n$$`;
                replace(() => ({ text }), true);
              }}
            />
          ) : null}
          <input
            ref={fileRef}
            type="file"
            accept={MEDIA_IMAGE_ACCEPT}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void insertImage(file);
              e.target.value = "";
            }}
          />
        </div>
      ) : null}
      <div className={cn("grid min-h-0 flex-1", showSource && showPreview && "lg:grid-cols-2")}>
        {showSource ? (
          <textarea
            ref={ref}
            value={value}
            aria-label="Content (MDX)"
            spellCheck
            placeholder={placeholder}
            onChange={(e) => {
              const next = e.target.value;
              const pos = e.target.selectionStart;
              onChange(next);
              // A `/` typed at the start of a line opens the insert menu.
              if (next.length === value.length + 1 && next[pos - 1] === "/" && (pos === 1 || next[pos - 2] === "\n")) {
                setSlashAt(pos - 1);
                setMenu("root");
              } else if (slashAt !== null) {
                setSlashAt(null);
                setMenu(null);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && menu) {
                e.preventDefault();
                setMenu(null);
                setSlashAt(null);
              }
            }}
            onPaste={(e) => {
              const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith("image/"));
              if (file && !uploading) {
                e.preventDefault();
                void insertImage(file);
              }
            }}
            className={cn(
              "min-h-[420px] w-full resize-none bg-transparent px-4 py-4 font-mono text-[13px] leading-[1.75] outline-none placeholder:text-muted-foreground/60 sm:px-6",
              showPreview && "lg:border-r lg:border-border/70",
              sourceClassName,
            )}
          />
        ) : null}
        {showPreview ? (
          <MdxPreviewPane
            value={value}
            header={previewHeader}
            className={cn(
              "bg-background px-4 py-5 sm:px-8",
              showSource && "hidden lg:block",
            )}
          />
        ) : null}
      </div>
    </div>
  );
}

function InsertMenu({
  view,
  setView,
  charts,
  papers,
  uploading,
  onPick,
  onClose,
}: {
  view: "root" | "chart" | "paper";
  setView: (view: "root" | "chart" | "paper") => void;
  charts: Option[];
  papers: Option[];
  uploading: boolean;
  onPick: (kind: "chart" | "paper" | "figure" | "callout" | "math", slug?: string) => void;
  onClose: () => void;
}) {
  const item =
    "flex w-full items-start gap-3 rounded-md px-2.5 py-2 text-left text-sm text-foreground transition-colors duration-150 hover:bg-accent";
  const key =
    "grid size-7 shrink-0 place-items-center rounded-md border border-border/70 bg-muted font-mono text-[11px] text-muted-foreground";
  const list = view === "chart" ? charts : papers;

  return (
    <div
      role="menu"
      className="absolute top-full left-2 z-30 mt-1 w-[min(320px,calc(100vw-2rem))] rounded-lg border border-border/70 bg-popover p-1.5 font-sans shadow-xl"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      {view === "root" ? (
        <>
          <button type="button" role="menuitem" className={item} onClick={() => setView("chart")} disabled={charts.length === 0}>
            <span className={key}>▥</span>
            <span>Chart<small className="block font-mono text-[11px] text-muted-foreground">pick from your {charts.length} charts</small></span>
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => onPick("figure")}>
            <span className={key}>{uploading ? <Spinner className="size-3" /> : "▣"}</span>
            <span>Figure<small className="block font-mono text-[11px] text-muted-foreground">upload an image (or paste one)</small></span>
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => setView("paper")} disabled={papers.length === 0}>
            <span className={key}>¶</span>
            <span>Paper card<small className="block font-mono text-[11px] text-muted-foreground">link one of your {papers.length} papers</small></span>
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => onPick("callout")}>
            <span className={key}>!</span>
            <span>Callout<small className="block font-mono text-[11px] text-muted-foreground">note, warning or result</small></span>
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => onPick("math")}>
            <span className={key}>∑</span>
            <span>Math block<small className="block font-mono text-[11px] text-muted-foreground">$$ … $$ rendered with KaTeX</small></span>
          </button>
        </>
      ) : (
        <>
          <button type="button" className="px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground hover:text-foreground" onClick={() => setView("root")}>
            ← {view === "chart" ? "charts" : "papers"}
          </button>
          <div className="max-h-64 overflow-y-auto">
            {list.map((option) => (
              <button key={option.slug} type="button" role="menuitem" className={item} onClick={() => onPick(view, option.slug)}>
                <span className="min-w-0">
                  <span className="block truncate font-serif font-semibold">{option.title}</span>
                  <small className="block truncate font-mono text-[11px] text-muted-foreground">{option.slug}</small>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
