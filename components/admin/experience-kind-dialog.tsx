"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { Field } from "@/components/admin/editor-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { upsertExperienceKind } from "@/lib/actions/admin";
import { MAX_PARTS, keyedParts, type ExperienceKind, type KindPart } from "@/lib/experience";
import { slugify } from "@/lib/format";

type DraftPart = { key?: string; label: string; type: KindPart["type"] };

/** What a new kind opens with: one empty part to name. */
const BLANK = { name: "", career: false, parts: [{ label: "", type: "text" }] as DraftPart[] };

/**
 * Adds a kind of record or changes one: its name, the parts its records'
 * stories have, and whether it belongs on the career line. Opened from the
 * kinds page and from the record editor's kind picker.
 */
export function ExperienceKindDialog({
  open,
  onOpenChange,
  kind,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The kind to change. Leave out to add one. */
  kind?: ExperienceKind;
  onSaved: (kind: ExperienceKind) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{kind ? `Change “${kind.name}”` : "New kind"}</DialogTitle>
          <DialogDescription>
            Every record of this kind gets these parts to fill in. Empty ones are skipped on the site.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted with the dialog, so it always starts from the kind it was opened on. */}
        <KindForm
          kind={kind}
          onCancel={() => onOpenChange(false)}
          onSaved={(saved) => {
            onOpenChange(false);
            onSaved(saved);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function KindForm({
  kind,
  onCancel,
  onSaved,
}: {
  kind?: ExperienceKind;
  onCancel: () => void;
  onSaved: (kind: ExperienceKind) => void;
}) {
  const [name, setName] = React.useState(kind?.name ?? BLANK.name);
  const [career, setCareer] = React.useState(kind?.career ?? BLANK.career);
  const [parts, setParts] = React.useState<DraftPart[]>(kind?.parts ?? BLANK.parts);
  const [pending, startTransition] = React.useTransition();
  const careerId = React.useId();

  function move(from: number, to: number) {
    setParts((all) => {
      const next = [...all];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  }

  function save() {
    const named = parts
      .map((part) => ({ ...part, label: part.label.trim() }))
      .filter((part) => part.label);
    startTransition(async () => {
      const result = await upsertExperienceKind({ id: kind?.id, name, career, parts: named });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(kind ? "Kind saved" : "Kind added");
      onSaved({
        id: result.id ?? kind?.id ?? "",
        slug: kind?.slug ?? slugify(name),
        name: name.trim(),
        career,
        parts: keyedParts(named, kind?.parts),
        sort_order: kind?.sort_order ?? Number.MAX_SAFE_INTEGER,
      });
    });
  }

  return (
    <form
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Field label="Name">
        <Input value={name} placeholder="Talk" onChange={(e) => setName(e.target.value)} />
      </Field>

      <div className="flex flex-col gap-1.5" role="group" aria-label="Parts of the story">
        <span className="font-mono text-[11px] text-muted-foreground uppercase">Parts of the story</span>
        {parts.map((part, i) => (
          <div key={i} className="flex items-center gap-1">
            <div className="relative min-w-0 flex-1">
              <Input
                aria-label={`Part ${i + 1}`}
                value={part.label}
                placeholder={part.type === "change" ? "what changed" : "what it was about"}
                onChange={(e) =>
                  setParts((all) => all.map((p, j) => (j === i ? { ...p, label: e.target.value } : p)))
                }
                className={part.type === "change" ? "pr-14 font-mono" : "font-mono"}
              />
              {part.type === "change" ? (
                <span
                  title="Before and after"
                  className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center gap-1 font-mono text-xs"
                >
                  <span className="text-red-700 dark:text-red-300">-</span>
                  <span className="text-brand">+</span>
                  <span className="sr-only">Before and after</span>
                </span>
              ) : null}
            </div>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`Move part ${i + 1} up`}
              disabled={i === 0}
              onClick={() => move(i, i - 1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`Move part ${i + 1} down`}
              disabled={i === parts.length - 1}
              onClick={() => move(i, i + 1)}
            >
              <ArrowDown />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`Remove part ${i + 1}`}
              onClick={() => setParts((all) => all.filter((_, j) => j !== i))}
            >
              <X />
            </Button>
          </div>
        ))}
        {parts.length < MAX_PARTS ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setParts((all) => [...all, { label: "", type: "text" }])}
            >
              <Plus /> Text part
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setParts((all) => [...all, { label: "", type: "change" }])}
            >
              <Plus /> Before and after
            </Button>
          </div>
        ) : null}
        {kind ? (
          <p className="text-xs text-muted-foreground">
            Rewording a part changes it everywhere. Removing one keeps what records already say under it.
          </p>
        ) : null}
      </div>

      <div className="flex items-start gap-3">
        <Switch
          id={careerId}
          checked={career}
          onCheckedChange={setCareer}
          aria-describedby={`${careerId}-note`}
          className="mt-0.5"
        />
        <div>
          <label htmlFor={careerId}>Belongs on the career line</label>
          <p id={`${careerId}-note`} className="text-xs text-muted-foreground">
            For jobs and degrees. Leave it off for things you did or made.
          </p>
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : null} {kind ? "Save kind" : "Add kind"}
        </Button>
      </DialogFooter>
    </form>
  );
}
