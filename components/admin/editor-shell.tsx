"use client";

import * as React from "react";
import Link from "@/components/site/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  History,
  MoreHorizontal,
  RefreshCw,
  Trash2,
} from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field as ShadField, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DeleteDialog, type DeleteProps } from "@/components/admin/delete-button";
import { RefreshSiteButton, useRefreshSite } from "@/components/admin/refresh-site-button";
import { StatusBadge } from "@/components/admin/status-badge";
import { Wordmark } from "@/components/site/wordmark";
import { slugify } from "@/lib/format";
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
 *   page's actions.
 * - The tab row under it holds the tabs (shadcn Tabs, line style) and the
 *   active tab's own tools, such as the MDX toolbar. On a laptop the tools sit
 *   beside the tabs; on narrower screens they get a row of their own. When
 *   the tabs or the tools don't fit, their row scrolls sideways (`ScrollRow`)
 *   rather than squashing or hiding anything.
 * - `EditorTab` is one tab's body. It scrolls by itself, so both rows above
 *   it are always in view.
 * - An editor with one page of fields uses `EditorPage` in place of the shell
 *   and its tabs: the same frame without a tab row.
 * - `useTabParam` keeps the open tab in the address (`?tab=writeup`).
 */

export type EditorTabItem<T extends string> = {
  value: T;
  label: React.ReactNode;
};

/**
 * The open tab, kept in the address as `?tab=` (`/admin/projects/…?tab=writeup`)
 * so a link, a bookmark or a reload opens the same tab. The first tab, the
 * `fallback`, leaves the address bare. Switching tabs replaces the history
 * entry rather than adding one, so Back leaves the editor instead of
 * stepping through its tabs.
 */
export function useTabParam<T extends string>(values: readonly T[], fallback: T) {
  const params = useSearchParams();
  const asked = params.get("tab");
  const tab = values.find((value) => value === asked) ?? fallback;

  const setTab = React.useCallback(
    (next: T) => {
      const url = new URL(window.location.href);
      if (next === fallback) url.searchParams.delete("tab");
      else url.searchParams.set("tab", next);
      window.history.replaceState(null, "", url);
    },
    [fallback],
  );

  return [tab, setTab] as const;
}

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
        <ScrollRow active={tab} className="w-full shrink-0 sm:w-auto">
          <TabsList
            variant="line"
            aria-label={label}
            className="h-11 w-max min-w-full justify-start gap-0 rounded-none p-0 px-1 sm:h-10 sm:px-2"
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
        </ScrollRow>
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
 * `EditorShell` for an editor whose fields all fit on one page: the header,
 * then the page, with no row of tabs between them.
 */
export function EditorPage({
  label,
  header,
  notice,
  children,
}: {
  /** Names the page for screen readers, e.g. "Experience editor". */
  label: string;
  header: React.ReactNode;
  /** Pinned under the header: a restore-draft banner. */
  notice?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={label}
      data-editor-shell=""
      className="absolute inset-0 z-10 flex flex-col bg-background"
    >
      {header}
      {notice}
      <div className={cn(TAB_BODY, "overflow-y-auto overscroll-contain")}>{children}</div>
    </section>
  );
}

const TAB_BODY = "flex min-h-0 flex-1 flex-col bg-card/40 text-base";

/**
 * A row that scrolls sideways when its items don't fit, instead of squashing
 * or hiding them: the tab list, the writing tools. There is no scrollbar.
 * While there is more one way, that edge fades out and shows an arrow that
 * scrolls the row (for a mouse, which can't swipe); a swipe, a trackpad or
 * tabbing through the items works too. When `active` changes, the selected
 * item (`aria-selected="true"`, such as the current tab, or the current page's
 * link) is brought into view.
 *
 * It only ever moves sideways: a vertical drag on it does nothing (iOS
 * would otherwise let the items be dragged up and down inside the row).
 *
 * `className` sizes the row in its parent; `rowClassName` lays out the
 * items, and other props (role, aria-label, handlers) go on the items' row.
 */
export function ScrollRow({
  active,
  className,
  rowClassName,
  style,
  children,
  ...props
}: React.ComponentProps<"div"> & { active?: string; rowClassName?: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [more, setMore] = React.useState({ before: false, after: false });

  React.useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const measure = () => {
      const end = row.scrollWidth - row.clientWidth;
      const before = row.scrollLeft > 1;
      const after = row.scrollLeft < end - 1;
      setMore((m) => (m.before === before && m.after === after ? m : { before, after }));
    };
    measure();
    row.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    for (const child of row.children) observer.observe(child);
    return () => {
      row.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, []);

  React.useEffect(() => {
    const row = ref.current;
    const item = row?.querySelector<HTMLElement>('[aria-selected="true"], [aria-current="page"]');
    if (!row || !item) return;
    const edge = 32;
    const box = row.getBoundingClientRect();
    const rect = item.getBoundingClientRect();
    const by =
      rect.left < box.left + edge
        ? rect.left - box.left - edge
        : rect.right > box.right - edge
          ? rect.right - box.right + edge
          : 0;
    if (by) row.scrollBy({ left: by, behavior: "smooth" });
  }, [active]);

  function page(direction: -1 | 1) {
    const row = ref.current;
    if (row) row.scrollBy({ left: direction * row.clientWidth * 0.7, behavior: "smooth" });
  }

  const fade = `linear-gradient(to right, ${more.before ? "transparent" : "#000"}, #000 32px, #000 calc(100% - 32px), ${more.after ? "transparent" : "#000"})`;

  return (
    <div className={cn("relative flex min-w-0", className)}>
      <div
        ref={ref}
        className={cn(
          "flex w-full min-w-0 touch-pan-x items-center overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          rowClassName,
        )}
        style={more.before || more.after ? { ...style, maskImage: fade, WebkitMaskImage: fade } : style}
        {...props}
      >
        {children}
      </div>
      {more.before ? <ScrollArrow side="before" onClick={() => page(-1)} /> : null}
      {more.after ? <ScrollArrow side="after" onClick={() => page(1)} /> : null}
    </div>
  );
}

function ScrollArrow({ side, onClick }: { side: "before" | "after"; onClick: () => void }) {
  const Icon = side === "before" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      // The items themselves are reachable with Tab; this is for a mouse.
      tabIndex={-1}
      aria-hidden
      onClick={onClick}
      // Keep the focus (and a phone's keyboard) where it is.
      onMouseDown={(e) => e.preventDefault()}
      className={cn(
        "absolute inset-y-0 z-10 grid w-7 place-items-center text-muted-foreground transition-colors hover:text-foreground",
        side === "before" ? "left-0" : "right-0",
      )}
    >
      <Icon className="size-4" />
    </button>
  );
}

/**
 * One tab's body. It scrolls on its own under the pinned rows; a tab that
 * manages its own scrolling (the MDX writer's two panes) passes
 * `scroll={false}` and fills the space instead. Its children stack in a
 * column, so one of them (`EditorColumns`) can grow to the bottom.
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
        TAB_BODY,
        scroll ? "overflow-y-auto overscroll-contain" : "overflow-hidden",
        className,
      )}
    >
      {children}
    </TabsContent>
  );
}

/**
 * The body of a tab you fill in (a card, settings, details): two panes that
 * use the editor's whole width from `lg`, the way the writer puts the source
 * beside its preview. The main pane (`children`) usually holds the fields;
 * `side` holds what they look like on the site (a card, a share preview) or
 * the sections you need less often (a PDF, versions). A line runs between the
 * panes to the bottom of the tab.
 *
 * `split="half"` gives each pane half the width. `split="rail"` keeps `side`
 * to 400px, for a preview the site draws at a fixed size (a project card) or
 * a list beside a wide table.
 *
 * On a phone the panes stack, `side` after the fields, or before them with
 * `sideFirst` (a preview you want to see as you fill the fields in). A side
 * pane with nothing in it is left out there.
 */
export function EditorColumns({
  side,
  split = "half",
  sideFirst = false,
  className,
  mainClassName,
  sideClassName,
  children,
}: {
  side?: React.ReactNode;
  split?: "half" | "rail";
  sideFirst?: boolean;
  className?: string;
  mainClassName?: string;
  sideClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      data-editor-columns=""
      className={cn(
        "grid lg:flex-1",
        split === "half" ? "lg:grid-cols-2" : "lg:grid-cols-[minmax(0,1fr)_400px]",
        className,
      )}
    >
      <div className={cn("min-w-0 px-4 sm:px-6", sideFirst && "order-2 lg:order-1", mainClassName)}>
        {children}
      </div>
      <div
        className={cn(
          "min-w-0 border-border/70 px-4 sm:px-6 lg:border-l",
          sideFirst ? "order-1 border-b lg:order-2 lg:border-b-0" : "border-t lg:border-t-0",
          !side && "max-lg:hidden",
          sideClassName,
        )}
      >
        {side}
      </div>
    </div>
  );
}

/**
 * What the fields look like on the site, in one of `EditorColumns`' panes:
 * a label on the pane's edge, and the preview centred under it at the size
 * the site draws it, held in view while the fields beside it scroll.
 */
export function LivePreview({
  label,
  note,
  className,
  children,
}: {
  label: string;
  note?: React.ReactNode;
  /** The preview's own width, e.g. `max-w-[340px]` for a project card. */
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="py-5 lg:sticky lg:top-0">
      <p className="mb-3 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
        {label}
        {note ? <span className="tracking-normal normal-case"> · {note}</span> : null}
      </p>
      <div className={cn("mx-auto", className)}>{children}</div>
    </div>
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

export type ContentStatus = "draft" | "published" | "archived";

const STATUSES: { value: ContentStatus; label: string; note: string }[] = [
  { value: "draft", label: "Draft", note: "only you see it" },
  { value: "published", label: "Published", note: "on the site" },
  { value: "archived", label: "Archived", note: "off the site, kept here" },
];

/** Draft, published or archived, as a menu's items. */
function StatusItems({ status, onChange }: { status: string; onChange: (status: ContentStatus) => void }) {
  return (
    <DropdownMenuRadioGroup value={status} onValueChange={(next) => onChange(next as ContentStatus)}>
      {STATUSES.map((s) => (
        <DropdownMenuRadioItem key={s.value} value={s.value} className="py-1.5">
          {s.label}
          <span className="text-xs text-muted-foreground">{s.note}</span>
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}

/**
 * The editor's top row, in the place and style of the admin's own top bar:
 * the address (`glyn.dev/admin/projects/jonz`, each segment a link back up),
 * status and save state on the left, the actions on the right. A phone keeps
 * the address, the save dot and Save, with everything else in a menu.
 *
 * With `onStatusChange` the status is a menu of its own (inside the ⋯ menu on
 * a phone). Like any field, a new status waits for Save. With `remove` the ⋯
 * menu ends in Delete, so no editor needs a tab for either.
 */
export function EditorHeader({
  backHref,
  backLabel,
  address,
  status,
  onStatusChange,
  dirty,
  savedNote,
  viewHref,
  viewLabel = "View page",
  remove,
  onSave,
  saving = false,
  saveLabel = "Save",
  saveShortLabel,
}: {
  backHref: string;
  /** The section, as the address bar names it: "projects". */
  backLabel: string;
  /** Stands in for the id at the end of the address: the slug. */
  address?: string;
  status?: string;
  onStatusChange?: (status: ContentStatus) => void;
  dirty: boolean;
  savedNote?: string;
  viewHref?: string;
  viewLabel?: string;
  /** Deletes what is being edited, once asked. The ⋯ menu then shows on a laptop too. */
  remove?: DeleteProps | null;
  onSave: () => void;
  saving?: boolean;
  saveLabel?: string;
  /** Said instead on a phone, where the address needs the room: "Update". */
  saveShortLabel?: string;
}) {
  const refresh = useRefreshSite();
  const [removing, setRemoving] = React.useState(false);
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border/60 bg-background/80 pr-3 pl-4 backdrop-blur-md max-[379px]:gap-1.5 max-[379px]:pl-3 sm:gap-3 sm:pr-4 sm:pl-6">
      {/* The address, as on every other page of the site: each segment
          but the last links back up. A phone drops `admin/` to keep room
          for the slug, which gives way last. */}
      <Wordmark lastLabel={address} compact className="sm:flex-initial" />
      {status && onStatusChange ? (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Status: ${status}`}
              className="group hidden h-8 shrink-0 items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
            >
              <StatusBadge
                status={status}
                className="h-6 pr-1.5 transition-colors duration-150 group-hover:bg-muted group-data-[state=open]:bg-muted"
                after={<ChevronDown aria-hidden className="size-3 opacity-60" />}
              />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60">
            <StatusItems status={status} onChange={onStatusChange} />
          </DropdownMenuContent>
        </DropdownMenu>
      ) : status ? (
        <StatusBadge status={status} className="hidden shrink-0 sm:inline-flex" />
      ) : null}
      <SaveState dirty={dirty} note={savedNote} />
      <span className="hidden flex-1 sm:block" />

      <RefreshSiteButton className="hidden lg:inline-flex" />
      {viewHref ? (
        <Button asChild variant="outline" className="hidden md:inline-flex">
          <Link href={viewHref} target="_blank">
            <ExternalLink /> {viewLabel}
          </Link>
        </Button>
      ) : null}
      <Button onClick={onSave} disabled={saving} className="h-9 px-3.5 max-[379px]:px-3 sm:h-8 sm:px-3">
        {saving ? <Spinner /> : null}
        {saveShortLabel ? (
          <>
            <span className="sm:hidden">{saveShortLabel}</span>
            <span className="max-sm:hidden">{saveLabel}</span>
          </>
        ) : (
          saveLabel
        )}
        <Shortcut keys="S" className="hidden sm:inline-flex" />
      </Button>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon-lg" aria-label="More" className={cn("bg-card", remove ? "lg:size-8" : "lg:hidden")}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={onStatusChange ? "w-60" : "w-52"}>
          {status && onStatusChange ? (
            <div className="sm:hidden">
              <DropdownMenuLabel>Status</DropdownMenuLabel>
              <StatusItems status={status} onChange={onStatusChange} />
              <DropdownMenuSeparator />
            </div>
          ) : null}
          {/* What the bar shows itself at this width stays out of the menu. */}
          {viewHref ? (
            <DropdownMenuItem asChild className="md:hidden">
              <Link href={viewHref} target="_blank">
                <ExternalLink /> {viewLabel}
              </Link>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            onSelect={refresh.refresh}
            disabled={refresh.pending}
            className="lg:hidden"
          >
            {refresh.pending ? <Spinner /> : <RefreshCw />} Refresh site
          </DropdownMenuItem>
          <DropdownMenuSeparator className="lg:hidden" />
          <DropdownMenuItem asChild>
            <Link href={backHref}>
              <ArrowLeft /> All {backLabel}
            </Link>
          </DropdownMenuItem>
          {remove ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(true)}>
                <Trash2 /> Delete {remove.label.toLowerCase()}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {remove ? <DeleteDialog {...remove} open={removing} onOpenChange={setRemoving} /> : null}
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
  // the server render (no storage) and hydration agree, and read only once:
  // autosave writes to the same key, and reading it again on a later render
  // would offer back the edits being made right now.
  const [openedKey] = React.useState(key);
  const opened = React.useRef<string | null | undefined>(undefined);
  const raw = React.useSyncExternalStore(
    noopSubscribe,
    () => (opened.current === undefined ? (opened.current = readStorage(openedKey)) : opened.current),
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

/**
 * The last part of a page's address, which every editor fills in from the
 * title until it is touched. It tidies what is typed as it goes.
 */
export function SlugField({
  label = "Address",
  prefix,
  aside,
  value,
  saved,
  live,
  breaks = "Links to the old address",
  onChange,
}: {
  label?: string;
  /** What comes before it, such as `/blog/`. */
  prefix?: string;
  aside?: React.ReactNode;
  value: string;
  /** The saved one. With `live`, changing it says what that breaks. */
  saved?: string;
  /** What is on the site at the saved address, such as "post"; empty when nothing is. */
  live?: string | false;
  /** What stops working when a live one changes. */
  breaks?: string;
  onChange: (slug: string) => void;
}) {
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <Field label={label} aside={aside}>
        <SlugInput prefix={prefix} value={value} onChange={onChange} />
      </Field>
      {live && value !== saved ? (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          This {live} is live. {breaks} will stop working after you save.
        </p>
      ) : null}
    </div>
  );
}

function SlugInput({
  id,
  prefix,
  value,
  onChange,
}: {
  /** From `Field`, for its label. */
  id?: string;
  prefix?: string;
  value: string;
  onChange: (slug: string) => void;
}) {
  const input = {
    id,
    value,
    spellCheck: false,
    autoCapitalize: "none",
    className: "font-mono",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const typed = e.target.value;
      // A hyphen at the end is one being typed. It goes on leaving the field.
      onChange(slugify(typed) + (/[a-z0-9][\s_-]$/i.test(typed) ? "-" : ""));
    },
    onBlur: () => onChange(slugify(value)),
  };
  if (!prefix) return <Input {...input} />;
  return (
    <InputGroup>
      <InputGroupAddon className="pl-2.5 font-mono text-base font-normal md:text-sm">
        {prefix}
      </InputGroupAddon>
      <InputGroupInput {...input} className="pl-0! font-mono" />
    </InputGroup>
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
