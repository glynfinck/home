"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ExternalLink, History, MoreHorizontal, RefreshCw } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field as ShadField, FieldLabel } from "@/components/ui/field";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RefreshSiteButton, useRefreshSite } from "@/components/admin/refresh-site-button";
import { StatusBadge } from "@/components/admin/status-badge";
import { Wordmark } from "@/components/site/wordmark";
import { cn } from "@/lib/utils";

/*
 * Every admin editor is built from the same few pieces, laid out like a
 * document app (Google Docs, Word): the chrome stays put and only the page
 * under it scrolls.
 *
 *   <EditorShell header={<EditorHeader … />} tabs={…} toolbar={…}>
 *     <EditorTab value="card">…</EditorTab>
 *     <EditorTab value="writeup" scroll={false}><MdxWriter … /></EditorTab>
 *   </EditorShell>
 *
 * - `EditorShell` fills the admin's work area. On editor pages it stands in
 *   for the admin's top bar (globals.css hides that bar while a shell is on
 *   the page), so the editor gains a row rather than stacking a new one.
 * - `EditorHeader` is that top row: the address, status, save state and the
 *   page's actions, with back and the title on a phone.
 * - The tab row under it holds the tabs (shadcn Tabs, line style) and the
 *   active tab's own tools, such as the MDX toolbar. On a laptop the tools sit
 *   beside the tabs; on narrower screens they get a row of their own.
 * - `EditorTab` is one tab's body. It scrolls by itself, so both rows above
 *   it are always in view.
 */

export type EditorTabItem<T extends string> = {
  value: T;
  label: React.ReactNode;
};

export function EditorShell<T extends string>({
  label,
  header,
  tabs,
  tab,
  onTabChange,
  toolbar,
  notice,
  tabRowClassName,
  children,
}: {
  /** Names the tab list for screen readers, e.g. "Project editor". */
  label: string;
  header: React.ReactNode;
  tabs: EditorTabItem<T>[];
  tab: T;
  onTabChange: (tab: T) => void;
  /** The active tab's tools, shown in the tab row. */
  toolbar?: React.ReactNode;
  /** Pinned under the tab row, above every tab: a restore-draft banner. */
  notice?: React.ReactNode;
  /** e.g. `lg:hidden` for an editor that shows every pane side by side there. */
  tabRowClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <Tabs
      value={tab}
      onValueChange={(next) => onTabChange(next as T)}
      data-editor-shell=""
      className="absolute inset-0 z-10 gap-0 bg-background"
    >
      {header}
      <div
        className={cn(
          "flex shrink-0 flex-wrap items-stretch border-b border-border/70 bg-card/60",
          tabRowClassName,
        )}
      >
        <TabsList
          variant="line"
          aria-label={label}
          className="h-11 w-full shrink-0 justify-start gap-0 overflow-x-auto rounded-none p-0 px-1 sm:h-10 sm:w-auto sm:px-2"
        >
          {tabs.map((item) => (
            <TabsTrigger
              key={item.value}
              value={item.value}
              className="h-full flex-1 rounded-none px-3 text-[13px] after:bg-brand group-data-horizontal/tabs:after:-bottom-px group-data-horizontal/tabs:after:inset-x-2 sm:flex-none sm:px-3.5"
            >
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {toolbar ? (
          <div className="flex h-11 w-full min-w-0 items-center border-t border-border/70 sm:h-10 xl:w-auto xl:flex-1 xl:border-t-0">
            <span aria-hidden className="mr-1 hidden h-5 w-px shrink-0 bg-border xl:block" />
            {toolbar}
          </div>
        ) : null}
      </div>
      {notice}
      {children}
    </Tabs>
  );
}

/**
 * One tab's body. It scrolls on its own under the pinned rows; a tab that
 * manages its own scrolling (the MDX writer's two panes) passes
 * `scroll={false}` and fills the space instead.
 */
export function EditorTab({
  value,
  scroll = true,
  className,
  children,
}: {
  value: string;
  scroll?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <TabsContent
      value={value}
      className={cn(
        "min-h-0 flex-1 bg-card/40 text-base",
        scroll ? "overflow-y-auto overscroll-contain" : "flex flex-col overflow-hidden",
        className,
      )}
    >
      {children}
    </TabsContent>
  );
}

/** "⌘S" on a Mac, "Ctrl S" elsewhere. */
export function Shortcut({ keys, className }: { keys: string; className?: string }) {
  return (
    <Kbd className={cn("bg-transparent px-0 font-mono text-[11px] text-inherit opacity-60", className)}>
      <span className="platform-mac:hidden">Ctrl {keys}</span>
      <span className="hidden platform-mac:inline">⌘{keys}</span>
    </Kbd>
  );
}

/**
 * The editor's top row, in the place and style of the admin's own top bar.
 * A laptop gets the address (each segment a link back up), status and save
 * state on the left and the actions on the right; a phone gets back, the
 * section and title, and Save, with everything else in a menu.
 */
export function EditorHeader({
  backHref,
  backLabel,
  title,
  address,
  status,
  dirty,
  savedNote,
  viewHref,
  viewLabel = "View page",
  onSave,
  saving = false,
  saveLabel = "Save",
}: {
  backHref: string;
  /** The section, as the address bar names it: "projects". */
  backLabel: string;
  /** The document's title, shown on a phone. */
  title: string;
  /** Stands in for the id at the end of the address: the slug. */
  address?: string;
  status?: string;
  dirty: boolean;
  savedNote?: string;
  viewHref?: string;
  viewLabel?: string;
  onSave: () => void;
  saving?: boolean;
  saveLabel?: string;
}) {
  const refresh = useRefreshSite();
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border/60 bg-background/80 pr-3 pl-1.5 backdrop-blur-md sm:gap-3 sm:pr-4 sm:pl-6">
      <Button asChild variant="ghost" size="icon-lg" className="text-muted-foreground sm:hidden">
        <Link href={backHref} aria-label={`Back to ${backLabel}`}>
          <ChevronLeft className="size-5" />
        </Link>
      </Button>
      <div className="min-w-0 flex-1 sm:hidden">
        <p className="truncate font-mono text-[11px] leading-4 text-muted-foreground">
          {backLabel}/{" "}
          {status ? (
            <span className={status === "published" ? "text-brand" : undefined}>{status}</span>
          ) : null}
        </p>
        <p className="truncate font-serif text-base leading-5 font-semibold">{title}</p>
      </div>

      <Wordmark lastLabel={address} className="hidden flex-initial sm:flex" />
      {status ? <StatusBadge status={status} className="hidden shrink-0 sm:inline-flex" /> : null}
      <SaveState dirty={dirty} note={savedNote} />
      <span className="hidden flex-1 sm:block" />

      <RefreshSiteButton className="hidden lg:inline-flex" />
      {viewHref ? (
        <Button asChild variant="outline" className="hidden sm:inline-flex">
          <Link href={viewHref} target="_blank">
            <ExternalLink /> {viewLabel}
          </Link>
        </Button>
      ) : null}
      <Button onClick={onSave} disabled={saving} className="h-9 px-3.5 sm:h-8 sm:px-3">
        {saving ? <Spinner /> : null}
        {saveLabel}
        <Shortcut keys="S" className="hidden sm:inline-flex" />
      </Button>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon-lg" aria-label="More" className="bg-card lg:hidden">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {viewHref ? (
            <DropdownMenuItem asChild>
              <Link href={viewHref} target="_blank">
                <ExternalLink /> {viewLabel}
              </Link>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={refresh.refresh} disabled={refresh.pending}>
            {refresh.pending ? <Spinner /> : <RefreshCw />} Refresh site
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={backHref}>
              <ArrowLeft /> All {backLabel}
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}

/** A dot, amber while there are unsaved edits; with words from `sm` up. */
function SaveState({ dirty, note }: { dirty: boolean; note?: string }) {
  const text = dirty ? "unsaved changes" : (note ?? "saved");
  return (
    <span
      aria-live="polite"
      title={text}
      className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] whitespace-nowrap text-muted-foreground"
    >
      <span aria-hidden className={cn("size-2 rounded-full sm:size-1.5", dirty ? "bg-amber-500" : "bg-brand")} />
      <span className="sr-only sm:not-sr-only">{text}</span>
    </span>
  );
}

/** A small segmented control in the editor bar, built on shadcn Tabs. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; className?: string }[];
  className?: string;
}) {
  return (
    <Tabs value={value} onValueChange={(next) => onChange(next as T)}>
      <TabsList className={className}>
        {options.map((option) => (
          <TabsTrigger
            key={option.value}
            value={option.value}
            className={cn("px-2.5 text-xs", option.className)}
          >
            {option.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

/** Warn before leaving the page with unsaved edits. */
export function useUnsavedGuard(dirty: boolean) {
  React.useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);
}

/** ⌘/Ctrl + key shortcuts for an editor. */
export function useShortcuts(map: Record<string, () => void>) {
  const ref = React.useRef(map);
  React.useEffect(() => {
    ref.current = map;
  });
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const action = ref.current[event.key.toLowerCase()];
      if (action) {
        event.preventDefault();
        action();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

/**
 * Keeps an unsaved copy of the form in this browser, so a closed tab or a
 * crash doesn't lose writing. Returns the stored copy (if it differs from what
 * was loaded) and a way to drop it.
 */
export function useLocalDraft<T>(key: string, values: T, saved: T) {
  // The copy found when the page opened. Read through useSyncExternalStore so
  // the server render (no storage) and hydration agree.
  const [initial] = React.useState(() => ({ key }));
  const raw = React.useSyncExternalStore(
    noopSubscribe,
    () => readStorage(initial.key),
    () => null,
  );
  const [dismissed, setDismissed] = React.useState(false);

  const stored = React.useMemo(() => {
    if (!raw || dismissed) return null;
    try {
      const parsed = JSON.parse(raw) as { values: T; at: number };
      return JSON.stringify(parsed.values) === JSON.stringify(saved) ? null : parsed;
    } catch {
      return null;
    }
    // `saved` only matters for the first comparison.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, dismissed]);

  React.useEffect(() => {
    // Don't overwrite an unrestored copy before the writer has decided.
    if (stored) return;
    const timer = setTimeout(() => {
      try {
        if (JSON.stringify(values) === JSON.stringify(saved)) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify({ values, at: Date.now() }));
      } catch {
        // Storage full or blocked: autosave is best effort.
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [key, values, saved, stored]);

  const discard = React.useCallback(() => {
    setDismissed(true);
    try {
      localStorage.removeItem(key);
    } catch {}
  }, [key]);

  /** Restored into the form: stop offering it; autosave takes over. */
  const accept = React.useCallback(() => setDismissed(true), []);

  return { stored, discard, accept };
}

const noopSubscribe = () => () => {};
function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** A section in a details drawer or tab. */
export function DetailSection({
  title,
  note,
  children,
}: {
  title: string;
  note?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 border-b border-border/70 py-5 last:border-b-0">
      <h2 className="flex items-baseline justify-between gap-3 font-mono text-[11px] font-medium tracking-wider text-foreground uppercase">
        {title}
        {note ? (
          <span className="font-normal tracking-normal text-muted-foreground normal-case">
            {note}
          </span>
        ) : null}
      </h2>
      {children}
    </section>
  );
}

/** "214 / 280": green while it fits, amber past the limit. */
export function CharCount({ value, max }: { value: string; max: number }) {
  return (
    <span
      className={cn(
        "font-mono text-[11px] tabular-nums",
        value.length > max ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground",
      )}
    >
      {value.length} / {max}
    </span>
  );
}

/** Offers back an unsaved copy that `useLocalDraft` found in this browser. */
export function DraftBanner<T>({
  draft,
  onRestore,
}: {
  draft: ReturnType<typeof useLocalDraft<T>>;
  onRestore: (values: T) => void;
}) {
  if (!draft.stored) return null;
  const at = new Date(draft.stored.at).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return (
    <Alert className="rounded-none border-x-0 border-t-0 border-amber-500/40 bg-amber-500/10 px-4 text-amber-800 sm:px-6 dark:text-amber-200">
      <History />
      <AlertDescription className="flex flex-wrap items-center gap-x-3 gap-y-2 text-inherit">
        Unsaved changes from {at} were kept in this browser.
        <span className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              onRestore(draft.stored!.values);
              draft.accept();
            }}
          >
            Restore
          </Button>
          <Button size="sm" variant="ghost" onClick={draft.discard}>
            Discard
          </Button>
        </span>
      </AlertDescription>
    </Alert>
  );
}

/**
 * A labelled field on shadcn Field: the label points at the one control
 * inside it (its own id, or one made here).
 */
export function Field({
  label,
  aside,
  children,
}: {
  label: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  const madeId = React.useId();
  // Point the label at a single control; a wrapper div gets no id.
  const child =
    React.isValidElement<{ id?: string }>(children) &&
    !(typeof children.type === "string" && !["input", "textarea", "select"].includes(children.type))
      ? children
      : null;
  const id = child?.props.id ?? madeId;
  return (
    <ShadField className="min-w-0 gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <FieldLabel htmlFor={id} className="font-mono text-[11px] font-normal text-muted-foreground uppercase">
          {label}
        </FieldLabel>
        {aside ? (
          <span className="font-mono text-[11px] text-muted-foreground">{aside}</span>
        ) : null}
      </div>
      {child && !child.props.id ? React.cloneElement(child, { id }) : children}
    </ShadField>
  );
}
