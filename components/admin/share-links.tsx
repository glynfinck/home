"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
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
import { Field } from "@/components/admin/editor-shell";
import { createShareLink, deleteShareLink } from "@/lib/actions/share-links";
import { slugify } from "@/lib/format";

export type ShareLinkRow = {
  id: string;
  code: string;
  label: string;
  target_path: string;
  clicks: number;
  last_clicked_at: string | null;
  created_at: string;
  visitors: number;
};

/** A new tagged link, and the list of existing ones with how each did. */
export function ShareLinks({
  links,
  siteUrl,
  targets,
}: {
  links: ShareLinkRow[];
  siteUrl: string;
  targets: { path: string; title: string }[];
}) {
  const router = useRouter();
  const [label, setLabel] = React.useState("");
  const [code, setCode] = React.useState("");
  const [codeTouched, setCodeTouched] = React.useState(false);
  const [target, setTarget] = React.useState("/");
  const [pending, startTransition] = React.useTransition();

  function create(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const result = await createShareLink({ label, code, target_path: target });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await copy(`${siteUrl}/r/${code}`);
      toast.success("Link made and copied");
      setLabel("");
      setCode("");
      setCodeTouched(false);
      router.refresh();
    });
  }

  return (
    <div className="grid grid-cols-1 gap-5 [&>*]:min-w-0">
      <form
        onSubmit={create}
        className="admin-rise grid grid-cols-1 gap-4 rounded-xl border border-border/70 bg-card p-4 sm:p-5"
      >
        <h2 className="font-mono text-[11px] font-medium tracking-wider uppercase">New link</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Who or where it's for">
            <Input
              value={label}
              placeholder="LinkedIn post, Acme recruiter…"
              onChange={(e) => {
                setLabel(e.target.value);
                if (!codeTouched) setCode(slugify(e.target.value).slice(0, 40));
              }}
            />
          </Field>
          <Field label="Code">
            <div className="flex items-center overflow-hidden rounded-md border border-input bg-background font-mono text-base md:text-sm">
              <span className="shrink-0 pl-3 text-muted-foreground">/r/</span>
              <input
                value={code}
                onChange={(e) => {
                  setCodeTouched(true);
                  setCode(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                }}
                className="min-w-0 flex-1 bg-transparent py-2 pr-3 outline-none"
              />
            </div>
          </Field>
        </div>
        <Field label="Goes to">
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
            <Input
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="font-mono sm:flex-1"
            />
            <Select value="" onValueChange={(path) => setTarget(path)}>
              <SelectTrigger aria-label="Pick a page" className="h-9 w-full min-w-0 sm:w-64">
                <SelectValue placeholder="Pick a page…" />
              </SelectTrigger>
              <SelectContent>
                {targets.map((t) => (
                  <SelectItem key={t.path} value={t.path}>
                    {t.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </Field>
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Button type="submit" size="sm" disabled={pending || !label.trim() || code.length < 2}>
            {pending ? <Spinner /> : <Plus className="size-4" />} Make link
          </Button>
          {code ? (
            <span className="min-w-0 max-w-full truncate font-mono text-xs text-muted-foreground">
              {siteUrl.replace(/^https?:\/\//, "")}/r/{code} → {target}
            </span>
          ) : null}
        </div>
      </form>

      <section className="admin-rise overflow-hidden rounded-xl border border-border/70 bg-card" style={{ "--i": 1 } as React.CSSProperties}>
        <header className="flex items-baseline justify-between gap-3 border-b border-border/70 px-4 py-2.5">
          <h2 className="font-mono text-[11px] font-medium tracking-wider uppercase">Links</h2>
          <span className="font-mono text-[11px] text-muted-foreground">clicks · visitors 90d</span>
        </header>
        {links.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No links yet. Make one for each place you share the site, and its visits show up here and on Analytics.
          </p>
        ) : (
          <ul className="divide-y divide-border/50">
            {links.map((link) => (
              <li key={link.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{link.label}</p>
                  <p className="truncate font-mono text-[11px] text-muted-foreground">
                    /r/{link.code} → {link.target_path}
                    {link.last_clicked_at
                      ? ` · last opened ${new Date(link.last_clicked_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
                      : " · not opened yet"}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-sm tabular-nums">
                  {link.clicks}
                  <span className="text-muted-foreground"> · {link.visitors}</span>
                </span>
                <CopyButton text={`${siteUrl}/r/${link.code}`} />
                <DeleteButton
                  label="Link"
                  description="The link will stop working and go to the home page instead. Past visits keep their tag."
                  action={() => deleteShareLink(link.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Clipboard blocked: the link is still shown in the list.
  }
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = React.useState(false);
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label="Copy link"
      onClick={async () => {
        await copy(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <Check className="size-4 text-brand" /> : <Copy className="size-4" />}
    </Button>
  );
}
