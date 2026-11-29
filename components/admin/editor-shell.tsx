"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, History } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field as ShadField, FieldLabel } from "@/components/ui/field";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/admin/status-badge";
import { cn } from "@/lib/utils";

/**
 * Editors run edge to edge inside the admin's work area: this cancels the
 * page padding the layout gives every other admin page.
 */
export function EditorFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-4 -my-5 flex min-h-[calc(100dvh-5.5rem)] flex-col sm:-mx-6 sm:-my-7 lg:-mx-8">
      {children}
    </div>
  );
}

/**
 * The editor's top bar: back to the list, status, save state, then the page's
 * own controls and the primary action. Sticks to the top while you write.
 */
export function EditorBar({
  backHref,
  backLabel,
  status,
  dirty,
  savedNote,
  children,
}: {
  backHref: string;
  backLabel: string;
  status?: string;
  dirty: boolean;
  savedNote?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="sticky top-0 z-20 flex min-h-12 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border/70 bg-background/90 px-4 py-2 font-mono text-xs text-muted-foreground backdrop-blur-md sm:px-6">
      <Link
        href={backHref}
        className="flex items-center gap-0.5 transition-colors duration-150 hover:text-foreground"
      >
        <ChevronLeft className="size-3.5" />
        <span className="hidden sm:inline">{backLabel}</span>
      </Link>
      {status ? <StatusBadge status={status} /> : null}
      <span className="flex items-center gap-1.5" aria-live="polite">
        <span
          aria-hidden
          className={cn(
            "size-1.5 rounded-full",
            dirty ? "bg-amber-500" : "bg-brand",
          )}
        />
        {dirty ? "unsaved changes" : (savedNote ?? "saved")}
      </span>
      <span className="flex-1" />
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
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
