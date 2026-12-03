"use client";

import "katex/dist/katex.min.css";

import * as React from "react";
import { ChevronDown, Code, Link2, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ScrollRow, Segmented, Shortcut } from "@/components/admin/editor-shell";
import { ProseSkeleton } from "@/components/admin/prose-skeleton";
import {
  MEDIA_IMAGE_ACCEPT,
  altFromFileName,
  uploadToMediaBucket,
} from "@/lib/media";
import { blocksTouched, changedLines } from "@/lib/mdx-block-lines";
import { isSlashCommand, linkText, replaceRange, wrapText } from "@/lib/text-edit";
import { cn } from "@/lib/utils";

export type WriterMode = "write" | "split" | "preview";
type Option = { slug: string; title: string };

/**
 * Compiles a draft through /admin/mdx-preview (the public pages' pipeline),
 * debounced, while `enabled`. `source` is the text `html` was rendered from,
 * so a caller can tell what has changed since. A failed compile (half-typed
 * MDX) keeps the last good render and reports the error beside it.
 */
export function useMdxPreview(value: string, enabled: boolean) {
  const [rendered, setRendered] = React.useState({ html: "", source: "" });
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      if (!value.trim()) {
        setRendered({ html: "", source: "" });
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
          setRendered({ html: data.html, source: value });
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

  return { html: rendered.html, source: rendered.source, error, loading };
}

/**
 * The rendered article beside the source. Until the first render arrives it
 * shows the article's shape in skeleton lines. After that, typing makes the
 * paragraph (or heading, list, embed) you're changing pulse like a skeleton,
 * or puts a skeleton line where a new paragraph will go, and when the new
 * render lands only the blocks that changed fade in; the rest stay put.
 */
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
  const { html, source, error, loading } = useMdxPreview(value, enabled);
  const empty = !value.trim();
  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-4 flex items-center justify-between font-mono text-[11px] text-brand">
        <span># preview · same renderer as the site</span>
        {loading ? <Spinner className="size-3.5" /> : null}
      </div>
      {header}
      {error ? (
        <p className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 font-mono text-xs leading-relaxed text-destructive">
          {error}
        </p>
      ) : null}
      {empty ? (
        <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>
      ) : html ? (
        <PreviewBlocks html={html} source={source} value={value} />
      ) : error ? null : (
        <ProseSkeleton />
      )}
    </div>
  );
}

/**
 * The rendered HTML, kept block by block: a new render replaces only the
 * top-level blocks that differ (so images and maths that didn't change
 * aren't redrawn) and fades those in. While `value` is ahead of the `source`
 * the HTML came from, the blocks the edit touches pulse (`data-pending`), or
 * a skeleton line marks where a new block will appear. Blocks know their
 * source line from the `data-line` the preview route adds.
 */
function PreviewBlocks({ html, source, value }: { html: string; source: string; value: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const keys = React.useRef(new WeakMap<Node, string>());
  const placeholder = React.useRef<HTMLElement | null>(null);

  React.useLayoutEffect(() => {
    const root = ref.current;
    if (root) patchBlocks(root, html, keys.current);
  }, [html]);

  React.useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const blocks = Array.from(root.children).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && !el.hasAttribute("data-preview-placeholder"),
    );
    const change = changedLines(source, value);
    const starts = blocks.map((el) => {
      const line = Number(el.dataset.line);
      return line > 0 ? line : undefined;
    });
    const touched = change && starts.some(Boolean) ? blocksTouched(starts, source, change) : null;

    const pending = new Set(touched && "blocks" in touched ? touched.blocks.map((i) => blocks[i]) : []);
    for (const el of blocks) el.toggleAttribute("data-pending", pending.has(el));

    if (touched && "before" in touched) {
      const line = (placeholder.current ??= newPlaceholder());
      const next = blocks[touched.before] ?? null;
      // Moving it would restart its pulse; only move it when it must.
      if (line.parentNode !== root || line.nextElementSibling !== next) root.insertBefore(line, next);
    } else {
      placeholder.current?.remove();
    }
  }, [html, source, value]);

  return <div ref={ref} data-mdx-preview="" className="prose-article" />;
}

function newPlaceholder() {
  const line = document.createElement("div");
  line.setAttribute("data-preview-placeholder", "");
  line.setAttribute("aria-hidden", "true");
  return line;
}

/** Top-level nodes of `html`, keyed by their markup without `data-line`. */
function keyOf(node: Node) {
  if (node instanceof Element) return node.outerHTML.replace(/^(<[^>]*?) data-line="\d+"/, "$1");
  return `#${node.nodeType}:${node.textContent ?? ""}`;
}

/**
 * Puts `html` into `root`, reusing every block that is the same as one
 * already there (moved, not redrawn) and marking the new ones `data-fresh`
 * so they fade in.
 */
function patchBlocks(root: HTMLElement, html: string, keys: WeakMap<Node, string>) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const incoming = Array.from(template.content.childNodes);

  const pool = new Map<string, Node[]>();
  for (const node of Array.from(root.childNodes)) {
    const key = keys.get(node);
    if (!key) continue;
    const list = pool.get(key);
    if (list) list.push(node);
    else pool.set(key, [node]);
  }

  const next = incoming.map((node) => {
    const key = keyOf(node);
    const reused = pool.get(key)?.shift();
    if (reused) {
      if (reused instanceof Element && node instanceof Element) {
        const line = node.getAttribute("data-line");
        if (line) reused.setAttribute("data-line", line);
        else reused.removeAttribute("data-line");
      }
      return reused;
    }
    keys.set(node, key);
    if (node instanceof HTMLElement) {
      node.setAttribute("data-fresh", "");
      node.addEventListener("animationend", () => node.removeAttribute("data-fresh"), { once: true });
    }
    return node;
  });

  next.forEach((node, i) => {
    const at = root.childNodes[i] ?? null;
    if (at !== node) root.insertBefore(node, at);
  });
  while (root.childNodes.length > next.length) root.lastChild!.remove();
}

export function wordCount(source: string) {
  const words = source
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<[^>]+>/g, " ")
    .match(/[A-Za-z0-9’'-]+/g);
  return words ? words.length : 0;
}

/*
 * The MDX writer comes in three parts so its tools can live in the editor's
 * pinned tab row while the text scrolls underneath:
 *
 *   const writer = useMdxWriter({ value, onChange, imagePrefix });
 *   <EditorShell toolbar={<MdxToolbar writer={writer} mode={mode} … />}>
 *     <EditorTab value="write" scroll={false}>
 *       <MdxWriter writer={writer} mode={mode} />
 *
 * Every insert keeps your place. The text area grows with its text inside a
 * pane that scrolls, and after an insert the caret is set before the text
 * area takes focus, with `preventScroll`, then only scrolled to if the insert
 * pushed it out of view. (Focusing first made the browser scroll to where a
 * re-rendered text area leaves its caret: the very end of the text.)
 */

/** Today plus 30 days, YYYY-MM-DD: a starting date for a new countdown. */
function inAMonth() {
  const d = new Date(Date.now() + 30 * 86_400_000);
  return d.toISOString().slice(0, 10);
}

/** This month, "Mon YYYY": a starting date for a new milestone. */
function thisMonth() {
  return new Date().toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

type InsertKind =
  | "chart"
  | "paper"
  | "figure"
  | "callout"
  | "math"
  | "countdown"
  | "milestone";

export type MdxWriterApi = ReturnType<typeof useMdxWriter>;

export function useMdxWriter({
  value,
  onChange,
  imagePrefix = "mdx",
  charts = [],
  papers = [],
  milestones = false,
}: {
  value: string;
  onChange: (value: string) => void;
  imagePrefix?: string;
  charts?: Option[];
  papers?: Option[];
  /** Offer timeline milestones in Insert (the About page). */
  milestones?: boolean;
}) {
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const scrollerRef = React.useRef<HTMLDivElement | null>(null);
  const fileRef = React.useRef<HTMLInputElement | null>(null);
  // Callback refs, so the hook hands out functions rather than ref objects.
  // The text box is mounted again each time its tab or the Write view comes
  // back, so it is sized to its text here, not only when the text changes;
  // and again when its width changes (rotating a phone, opening Split) or
  // the fonts arrive, both of which rewrap the lines.
  const bindTextarea = React.useCallback((el: HTMLTextAreaElement | null) => {
    textareaRef.current = el;
    if (!el) return;
    const fit = () => {
      if (el.isConnected) fitHeight(el, scrollerRef.current);
    };
    fit();
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit();
    });
    observer.observe(el);
    void document.fonts?.ready.then(fit);
    return () => {
      observer.disconnect();
      if (textareaRef.current === el) textareaRef.current = null;
    };
  }, []);
  const bindScroller = React.useCallback((el: HTMLDivElement | null) => {
    scrollerRef.current = el;
  }, []);
  const bindFile = React.useCallback((el: HTMLInputElement | null) => {
    fileRef.current = el;
  }, []);
  const [uploading, setUploading] = React.useState(false);
  const [insertOpen, setInsertOpen] = React.useState(false);
  /** Where a `/` opened the insert menu: the insert replaces it. */
  const slashAt = React.useRef<number | null>(null);
  /** The same, kept for a figure while its upload runs. */
  const figureAt = React.useRef<number | null>(null);
  /** The selection to restore once the edited text is on screen. */
  const pending = React.useRef<{ selection: [number, number]; scrollTop: number } | null>(null);

  // Read through refs so an upload that finishes later edits the latest text.
  const latest = React.useRef({ value, onChange });
  React.useLayoutEffect(() => {
    latest.current = { value, onChange };
  });

  // Runs after React has put the new text in the DOM and before it paints.
  React.useLayoutEffect(() => {
    const el = textareaRef.current;
    const scroller = scrollerRef.current;
    if (el) fitHeight(el, scroller);
    const next = pending.current;
    if (!el || !next) return;
    pending.current = null;
    if (scroller) scroller.scrollTop = next.scrollTop;
    el.setSelectionRange(next.selection[0], next.selection[1]);
    el.focus({ preventScroll: true });
    if (scroller) revealCaret(el, scroller, next.selection[1]);
  }, [value]);

  /**
   * Replaces the selection (or the `/` that opened the menu) with `text`.
   * `build` sees the selected text, so wrapping keeps it.
   */
  const edit = React.useCallback(
    (
      build: (selected: string) => { text: string; select?: [number, number] },
      { block = false, from }: { block?: boolean; from?: number | null } = {},
    ) => {
      const el = textareaRef.current;
      const current = latest.current.value;
      const end = el?.selectionEnd ?? current.length;
      const anchor = from ?? slashAt.current;
      const start = anchor ?? el?.selectionStart ?? current.length;
      const selected = anchor !== null && anchor !== undefined ? "" : current.slice(start, end);
      const { text, select } = build(selected);
      const result = replaceRange(current, start, end, text, { block, select });
      slashAt.current = null;
      pending.current = {
        selection: result.selection,
        scrollTop: scrollerRef.current?.scrollTop ?? 0,
      };
      latest.current.onChange(result.value);
    },
    [],
  );

  const insertImage = React.useCallback(
    async (file: File, from: number | null = null) => {
      setUploading(true);
      try {
        const url = await uploadToMediaBucket(file, imagePrefix);
        edit(() => ({ text: `<Figure src="${url}" alt="${altFromFileName(file.name)}" />` }), {
          block: true,
          from,
        });
      } catch (error) {
        toast.error("Upload failed", {
          description: error instanceof Error ? error.message : undefined,
        });
      } finally {
        setUploading(false);
      }
    },
    [edit, imagePrefix],
  );

  const actions = React.useMemo(
    () => ({
      heading: (level: 2 | 3) =>
        edit(
          (s) => {
            const prefix = `${"#".repeat(level)} `;
            const inner = s || "Heading";
            return { text: `${prefix}${inner}`, select: [prefix.length, prefix.length + inner.length] };
          },
          { block: true },
        ),
      bold: () => edit((s) => wrapText(s, "**", "**", "bold text")),
      italic: () => edit((s) => wrapText(s, "_", "_", "italic text")),
      code: () => edit((s) => wrapText(s, "`", "`", "code")),
      math: () => edit((s) => wrapText(s, "$", "$", "x")),
      link: () => edit(linkText),
      insert: (kind: InsertKind, slug?: string) => {
        if (kind === "figure") {
          figureAt.current = slashAt.current;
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
                : kind === "countdown"
                  ? `<Countdown to="${inAMonth()}" label="the thing" />`
                  : kind === "milestone"
                    ? `<Milestone when="${thisMonth()}">What happened</Milestone>`
                    : `$$\nx\n$$`;
        // Select the placeholder, so typing replaces it.
        const word =
          kind === "callout"
            ? "Note"
            : kind === "math"
              ? "x"
              : kind === "countdown"
                ? "the thing"
                : kind === "milestone"
                  ? "What happened"
                  : null;
        const at = word ? text.indexOf(word) : -1;
        const select: [number, number] | undefined =
          word && at >= 0 ? [at, at + word.length] : undefined;
        // A countdown sits inside a sentence; the rest are blocks.
        edit(() => ({ text, select }), { block: kind !== "countdown" });
      },
    }),
    [edit],
  );

  /** Puts the caret back in the text without moving the page. */
  const focus = React.useCallback(() => {
    textareaRef.current?.focus({ preventScroll: true });
  }, []);

  const openInsert = React.useCallback((open: boolean) => {
    setInsertOpen(open);
    if (!open) slashAt.current = null;
  }, []);

  const textareaProps = {
    value,
    onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const next = e.target.value;
      const pos = e.target.selectionStart;
      latest.current.onChange(next);
      // A `/` typed at the start of a line opens the insert menu.
      if (isSlashCommand(value, next, pos)) {
        slashAt.current = pos - 1;
        setInsertOpen(true);
      }
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const key = e.key.toLowerCase();
      const run = key === "b" ? actions.bold : key === "i" ? actions.italic : key === "k" ? actions.link : null;
      if (run) {
        e.preventDefault();
        run();
      }
    },
    onPaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith("image/"));
      if (file && !uploading) {
        e.preventDefault();
        void insertImage(file);
      }
    },
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void insertImage(file, figureAt.current);
    figureAt.current = null;
    e.target.value = "";
  };

  return {
    value,
    charts,
    papers,
    milestones,
    uploading,
    insertOpen,
    openInsert,
    actions,
    focus,
    textareaProps,
    bindTextarea,
    bindScroller,
    bindFile,
    onFileChange,
  };
}

/**
 * Grows the text area to fit its text, so the pane around it does the
 * scrolling. Keeps the pane where it was while the height is re-measured.
 * The text area keeps `overflow-y: auto`, so if it is ever left unfitted it
 * scrolls by itself rather than trapping the text.
 */
function fitHeight(el: HTMLTextAreaElement, scroller: HTMLElement | null) {
  const top = scroller?.scrollTop ?? 0;
  el.style.minHeight = "0px";
  // A couple of spare pixels, so rounding never leaves the box a scrollbar.
  el.style.minHeight = `${el.scrollHeight + 2}px`;
  if (scroller) scroller.scrollTop = top;
}

const MIRRORED = [
  "box-sizing",
  "width",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "font-variant-ligatures",
  "letter-spacing",
  "line-height",
  "tab-size",
  "text-indent",
  "text-transform",
  "word-spacing",
];

/**
 * Scrolls the pane the least it can to show the caret, if an insert pushed
 * it out of view. The caret's line is found by laying the text out in a
 * hidden copy of the text area.
 */
function revealCaret(el: HTMLTextAreaElement, scroller: HTMLElement, pos: number) {
  const style = getComputedStyle(el);
  const mirror = document.createElement("div");
  for (const name of MIRRORED) mirror.style.setProperty(name, style.getPropertyValue(name));
  mirror.style.position = "absolute";
  mirror.style.visibility = "hidden";
  mirror.style.top = "0";
  mirror.style.left = "-9999px";
  mirror.style.whiteSpace = "pre-wrap";
  mirror.style.overflowWrap = "break-word";
  mirror.textContent = el.value.slice(0, pos);
  const marker = document.createElement("span");
  marker.textContent = "​";
  mirror.appendChild(marker);
  document.body.appendChild(mirror);
  const caretTop = marker.offsetTop;
  const lineHeight = marker.offsetHeight || parseFloat(style.lineHeight) || 20;
  mirror.remove();

  const textTop = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
  const top = textTop + caretTop;
  const margin = Math.min(64, scroller.clientHeight / 4);
  if (top < scroller.scrollTop + margin) {
    scroller.scrollTop = Math.max(0, top - margin);
  } else if (top + lineHeight > scroller.scrollTop + scroller.clientHeight - margin) {
    scroller.scrollTop = top + lineHeight - scroller.clientHeight + margin;
  }
}

/**
 * The writing tools, for the editor's pinned tab row: headings, inline
 * formatting, math, the Insert menu (also opened by typing `/` at the start
 * of a line), a word count, and Write / Split / Preview. When the tools
 * don't fit (a phone) they scroll sideways, with Insert first, while Write /
 * Preview stays put at the end of the row.
 */
export function MdxToolbar({
  writer,
  mode,
  onModeChange,
  meta,
}: {
  writer: MdxWriterApi;
  mode: WriterMode;
  onModeChange: (mode: WriterMode) => void;
  /** A short note before the view switch: "412 words". */
  meta?: React.ReactNode;
}) {
  const { actions, charts, papers, milestones, uploading, bindFile, onFileChange } = writer;
  const interactedOutside = React.useRef(false);
  const writing = mode !== "preview";
  const wide = useWideScreen();

  const figure = (
    <InsertAction mark="▣" title="Figure" note="upload an image (or paste one)" onSelect={() => actions.insert("figure")} />
  );
  const callout = (
    <InsertAction mark="!" title="Callout" note="note, warning or result" onSelect={() => actions.insert("callout")} />
  );
  const countdown = (
    <InsertAction mark="⏱" title="Countdown" note="days to a date, counted live" onSelect={() => actions.insert("countdown")} />
  );
  const milestone = milestones ? (
    <InsertAction mark="◆" title="Milestone" note="a timeline entry, here in the story" onSelect={() => actions.insert("milestone")} />
  ) : null;
  const math = (
    <InsertAction mark="∑" title="Math block" note="$$ … $$ rendered with KaTeX" onSelect={() => actions.insert("math")} />
  );

  return (
    <TooltipProvider delayDuration={400}>
      <div className="flex h-full min-w-0 flex-1 items-center gap-1 pr-1 pl-1 sm:gap-2 sm:pr-3 sm:pl-2">
        <ScrollRow
          role="toolbar"
          aria-label="Formatting"
          className={cn("flex-1", !writing && "invisible")}
          rowClassName="gap-0.5"
          // Keep the text's focus and selection while a tool is clicked.
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest("button")) e.preventDefault();
          }}
        >
          <Tool label="Heading 2" onClick={() => actions.heading(2)} className="font-mono text-xs">
            H2
          </Tool>
          <Tool label="Heading 3" onClick={() => actions.heading(3)} className="font-mono text-xs">
            H3
          </Tool>
          <ToolDivider />
          <Tool label="Bold" keys="B" onClick={actions.bold} className="font-mono text-[13px] font-bold">
            B
          </Tool>
          <Tool label="Italic" keys="I" onClick={actions.italic} className="font-serif text-[15px] italic">
            I
          </Tool>
          <Tool label="Link" keys="K" onClick={actions.link}>
            <Link2 />
          </Tool>
          <Tool label="Inline code" onClick={actions.code}>
            <Code />
          </Tool>
          <Tool label="Inline math, $x$" onClick={actions.math} className="text-[15px]">
            ∑
          </Tool>
          <ToolDivider className="max-sm:hidden" />
          <DropdownMenu modal={false} open={writer.insertOpen} onOpenChange={writer.openInsert}>
            {/* First on a phone, so it is in view without scrolling. */}
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 shrink-0 gap-1 px-2 text-brand hover:text-brand aria-expanded:text-brand max-sm:order-first sm:h-7"
              >
                {uploading ? <Spinner /> : <Plus />} Insert
                <ChevronDown className="size-3 opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              className="w-72"
              onInteractOutside={() => {
                interactedOutside.current = true;
              }}
              onCloseAutoFocus={(e) => {
                // Back to the text, unless the click that closed the menu
                // went somewhere else on purpose.
                e.preventDefault();
                if (!interactedOutside.current) writer.focus();
                interactedOutside.current = false;
              }}
            >
              {wide ? (
                <>
                  <PickerSub
                    mark="▥"
                    title="Chart"
                    note={`pick from your ${charts.length} charts`}
                    options={charts}
                    onPick={(slug) => actions.insert("chart", slug)}
                  />
                  {figure}
                  <PickerSub
                    mark="¶"
                    title="Paper card"
                    note={`link one of your ${papers.length} papers`}
                    options={papers}
                    onPick={(slug) => actions.insert("paper", slug)}
                  />
                  {callout}
                  {milestone}
                  {countdown}
                  {math}
                </>
              ) : (
                // A phone has no room for side menus, so charts and papers
                // are listed in the menu itself.
                <>
                  {figure}
                  {milestone}
                  {callout}
                  {countdown}
                  {math}
                  <PickerGroup label="Chart" options={charts} onPick={(slug) => actions.insert("chart", slug)} />
                  <PickerGroup label="Paper card" options={papers} onPick={(slug) => actions.insert("paper", slug)} />
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <ToolDivider className="order-first sm:hidden" />
          <input
            ref={bindFile}
            type="file"
            accept={MEDIA_IMAGE_ACCEPT}
            className="hidden"
            onChange={onFileChange}
          />
        </ScrollRow>
        {meta ? (
          <span className="hidden shrink-0 font-mono text-[11px] whitespace-nowrap text-muted-foreground md:inline">
            {meta}
          </span>
        ) : null}
        <Segmented
          className="hidden lg:inline-flex"
          value={mode}
          onChange={onModeChange}
          options={[
            { value: "write", label: "Write" },
            { value: "split", label: "Split" },
            { value: "preview", label: "Preview" },
          ]}
        />
        <Segmented
          className="shrink-0 lg:hidden"
          value={mode === "split" ? "write" : mode}
          onChange={onModeChange}
          options={[
            { value: "write", label: "Write" },
            { value: "preview", label: "Preview" },
          ]}
        />
      </div>
    </TooltipProvider>
  );
}

function Tool({
  label,
  keys,
  onClick,
  className,
  children,
}: {
  label: string;
  keys?: string;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={label}
          onClick={onClick}
          className={cn("size-8 shrink-0 text-muted-foreground sm:size-7", className)}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        {label}
        {keys ? <Shortcut keys={keys} className="opacity-80" /> : null}
      </TooltipContent>
    </Tooltip>
  );
}

function ToolDivider({ className }: { className?: string }) {
  return <span aria-hidden className={cn("mx-1 h-4 w-px shrink-0 bg-border", className)} />;
}

/** True from the `sm` breakpoint up (and on the server). */
function useWideScreen() {
  return React.useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia("(min-width: 640px)");
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia("(min-width: 640px)").matches,
    () => true,
  );
}

function InsertAction({
  onSelect,
  ...item
}: {
  mark: string;
  title: string;
  note: string;
  onSelect: () => void;
}) {
  return (
    <DropdownMenuItem className="py-1.5" onSelect={onSelect}>
      <InsertItem {...item} />
    </DropdownMenuItem>
  );
}

/** A kind of block picked from a list (charts, papers), in a side menu. */
function PickerSub({
  options,
  onPick,
  ...item
}: {
  mark: string;
  title: string;
  note: string;
  options: Option[];
  onPick: (slug: string) => void;
}) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={options.length === 0} className="py-1.5">
        <InsertItem {...item} />
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="max-h-72 w-64 overflow-y-auto">
        {options.map((option) => (
          <DropdownMenuItem key={option.slug} onSelect={() => onPick(option.slug)}>
            <OptionLabel option={option} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/** The same list, laid out in the menu itself (phones). */
function PickerGroup({
  label,
  options,
  onPick,
}: {
  label: string;
  options: Option[];
  onPick: (slug: string) => void;
}) {
  if (options.length === 0) return null;
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel className="font-mono text-[11px] font-normal text-muted-foreground uppercase">
          {label}
        </DropdownMenuLabel>
        {options.map((option) => (
          <DropdownMenuItem key={option.slug} onSelect={() => onPick(option.slug)}>
            <OptionLabel option={option} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
    </>
  );
}

function InsertItem({ mark, title, note }: { mark: string; title: string; note: string }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-md border border-border/70 bg-muted font-mono text-[11px] text-muted-foreground">
        {mark}
      </span>
      <span className="min-w-0">
        <span className="block">{title}</span>
        <small className="block truncate font-mono text-[11px] text-muted-foreground">{note}</small>
      </span>
    </span>
  );
}

function OptionLabel({ option }: { option: Option }) {
  return (
    <span className="min-w-0">
      <span className="block truncate font-serif font-semibold">{option.title}</span>
      <small className="block truncate font-mono text-[11px] text-muted-foreground">{option.slug}</small>
    </span>
  );
}

/**
 * The writing surface: the MDX source and the live preview beside or instead
 * of it. Each pane scrolls on its own. `sourceHeader` sits above the text in
 * the source pane and scrolls away with it, like a document's title.
 */
export function MdxWriter({
  writer,
  mode,
  placeholder,
  sourceHeader,
  previewHeader,
  className,
}: {
  writer: MdxWriterApi;
  mode: WriterMode;
  placeholder?: string;
  sourceHeader?: React.ReactNode;
  previewHeader?: React.ReactNode;
  className?: string;
}) {
  const showSource = mode !== "preview";
  const showPreview = mode !== "write";
  const split = showSource && showPreview;
  const { bindScroller, bindTextarea, textareaProps, value } = writer;

  return (
    <div className={cn("grid min-h-0 flex-1", split && "lg:grid-cols-2", className)}>
      {showSource ? (
        <div
          ref={bindScroller}
          className={cn(
            "flex min-h-0 flex-col overflow-y-auto overscroll-contain",
            split && "lg:border-r lg:border-border/70",
          )}
        >
          {sourceHeader}
          <textarea
            ref={bindTextarea}
            {...textareaProps}
            aria-label="Content (MDX)"
            spellCheck
            placeholder={placeholder}
            className="min-h-40 w-full flex-1 resize-none overflow-y-auto bg-transparent px-4 pt-4 pb-[40vh] font-mono text-base leading-[1.75] md:text-[13px] outline-none placeholder:text-muted-foreground/60 sm:px-6"
          />
        </div>
      ) : null}
      {showPreview ? (
        <div
          className={cn(
            "min-h-0 overflow-y-auto overscroll-contain bg-background px-4 py-5 sm:px-8",
            split && "hidden lg:block",
          )}
        >
          <MdxPreviewPane value={value} header={previewHeader} className="pb-[30vh]" />
        </div>
      ) : null}
    </div>
  );
}
