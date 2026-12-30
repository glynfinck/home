"use client";

import * as React from "react";
import Link from "@/components/site/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Pencil, Plus } from "lucide-react";

import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { AdminList } from "@/components/admin/admin-list";
import { ADMIN_PAGES } from "@/components/admin/admin-pages";
import { DeleteButton } from "@/components/admin/delete-button";
import { ExperienceKindDialog } from "@/components/admin/experience-kind-dialog";
import { Button } from "@/components/ui/button";
import { deleteExperienceKind } from "@/lib/actions/admin";
import type { ExperienceKind } from "@/lib/experience";

/** The kinds a record can be: each with its parts, how many records use it, and its dialog. */
export function ExperienceKinds({ kinds }: { kinds: (ExperienceKind & { uses: number })[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  // Kept while the dialog closes, so its words don't change as it fades out.
  const [editing, setEditing] = React.useState<ExperienceKind>();

  function edit(kind?: ExperienceKind) {
    setEditing(kind);
    setOpen(true);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminPageHeader
        {...ADMIN_PAGES.experienceKinds}
        actions={
          <>
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/experience">
                <ArrowLeft className="size-4" /> Experience
              </Link>
            </Button>
            <Button size="sm" onClick={() => edit()}>
              <Plus className="size-4" /> New kind
            </Button>
          </>
        }
      />
      <AdminList summary={`${kinds.length} kinds`} empty="No kinds yet.">
        {kinds.map((kind) => (
          <div key={kind.id} className="flex items-center gap-2 py-4 sm:gap-4">
            <div className="min-w-0 flex-1">
              <p className="leading-snug font-medium tracking-tight">{kind.name}</p>
              <p className="mt-1 font-mono text-xs leading-relaxed text-muted-foreground">
                {kind.parts.map((part, i) => (
                  <React.Fragment key={part.key}>
                    {i > 0 ? ", " : null}
                    <span className="whitespace-nowrap">
                      {part.label}
                      {part.type === "change" ? " (before and after)" : ""}
                    </span>
                  </React.Fragment>
                ))}
              </p>
              <p className="mt-1 font-mono text-xs text-muted-foreground sm:hidden">
                {[kind.career ? "career line" : null, usesOf(kind.uses)].filter(Boolean).join(", ")}
              </p>
            </div>
            {kind.career ? (
              <span className="hidden shrink-0 font-mono text-xs text-brand sm:block">career line</span>
            ) : null}
            <span className="hidden w-24 shrink-0 text-right font-mono text-xs text-muted-foreground tabular-nums sm:block">
              {usesOf(kind.uses)}
            </span>
            <span className="flex shrink-0 items-center justify-end sm:w-20">
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Change ${kind.name}`}
                onClick={() => edit(kind)}
              >
                <Pencil className="size-4" />
              </Button>
              {kind.uses === 0 ? (
                <DeleteButton
                  label={kind.name}
                  description="No record uses this kind, so nothing else changes."
                  action={() => deleteExperienceKind(kind.id)}
                />
              ) : null}
            </span>
          </div>
        ))}
      </AdminList>
      <ExperienceKindDialog
        open={open}
        onOpenChange={setOpen}
        kind={editing}
        onSaved={() => router.refresh()}
      />
    </div>
  );
}

const usesOf = (n: number) => (n === 0 ? "not used" : n === 1 ? "1 record" : `${n} records`);
