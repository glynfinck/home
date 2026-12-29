"use client";

import * as React from "react";
import { ExternalLink, Link2, Plus, UserCheck, X } from "lucide-react";
import { toast } from "sonner";

import {
  CharCount,
  DetailSection,
  EditorColumns,
  EditorHeader,
  EditorShell,
  EditorTab,
  Field,
  LivePreview,
  Segmented,
  useTabParam,
} from "@/components/admin/editor-shell";
import { TagPicker } from "@/components/admin/tag-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { slugify } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Tick } from "./bits";
import { BranchRows, place } from "./branches";
import { KINDS, type KindId } from "./kinds";
import { RECORDS, type Rec } from "./records";

const TABS = [
  { value: "record", label: "Record" },
  { value: "settings", label: "Settings" },
] as const;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const LINE_MAX = 90;
const STORY_MAX = 150;
const CHANGE = "what changed";

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Prototype: every control works on the page, and nothing is saved. */
export function RecordEditor({ initial }: { initial: Rec }) {
  const isNew = initial.id === "new";
  const [rec, setRec] = React.useState(initial);
  const [parts, setParts] = React.useState<Record<string, string>>(
    Object.fromEntries((initial.story ?? []).map(({ k, v }) => [k, v])),
  );
  const [diff, setDiff] = React.useState(initial.diff ?? [{ before: "", after: "" }]);
  const [keywords, setKeywords] = React.useState<string[]>(
    initial.id === "issue" ? ["kx", "q", "incident investigation", "root cause", "ai agents"] : [],
  );
  const [tab, setTab] = useTabParam(TABS.map((t) => t.value), "record");
  const [kindOpen, setKindOpen] = React.useState(false);
  const [status, setStatus] = React.useState<"draft" | "published" | "archived">(isNew ? "draft" : "published");
  // The preview is the site's own row: closed on a phone, where it sits above
  // the fields, and open beside them on a laptop.
  const [wide, setWide] = React.useState(false);
  React.useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const read = () => setWide(query.matches);
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, []);

  const set = <K extends keyof Rec>(key: K, value: Rec[K]) => setRec((r) => ({ ...r, [key]: value }));
  const kind = KINDS[rec.kind];
  const [year, month] = [rec.date.slice(0, 4), rec.date.slice(5)];

  const live: Rec = {
    ...rec,
    title: rec.title || "Untitled record",
    line: rec.line || "One line that says what it was.",
    story: kind.parts.map((k) => ({ k, v: parts[k] ?? "" })),
    diff: diff.some((d) => d.before && d.after) ? diff.filter((d) => d.before && d.after) : undefined,
  };
  const all = place([...RECORDS.filter((r) => r.id !== rec.id), live]);
  const at = all.findIndex((p) => p.rec.id === rec.id);
  const near = all.slice(Math.max(0, at - 1), at + 2);
  const lane = all[at]?.lane ?? 2;
  const below = all.slice(at + 1).find((p) => p.lane === 0)?.rec.title;
  const placed =
    lane === 0
      ? "on the career line"
      : lane === 1
        ? `built there, above ${RECORDS.find((r) => r.id === rec.parent)?.title}`
        : `own time, ${below ? `above ${below}` : "at the bottom"}`;

  const count = kind.parts.reduce((n, k) => n + words(parts[k] ?? ""), 0);
  const jobs = RECORDS.filter((r) => KINDS[r.kind].career && !r.parent && r.id !== rec.id);
  const dirty = JSON.stringify(rec) !== JSON.stringify(initial);

  return (
    <EditorShell
      label="Experience editor"
      tabs={[...TABS]}
      tab={tab}
      onTabChange={setTab}
      header={
        <EditorHeader
          backHref="/admin/experience"
          backLabel="experience"
          address={isNew ? slugify(rec.title) || "new" : rec.id}
          status={status}
          dirty={dirty}
          savedNote={isNew ? "not saved yet" : "saved"}
          viewHref={isNew ? undefined : `/experience?open=${rec.id}`}
          onSave={() => toast("This is a prototype, so nothing is saved.")}
        />
      }
    >
      <EditorTab value="record">
        <EditorColumns
          sideFirst
          sideClassName="bg-background"
          side={
            <LivePreview label="Live row" note={placed} className="max-w-2xl">
              <BranchRows key={String(wide)} rows={near} all={all} open={wide ? rec.id : undefined} narrow />
            </LivePreview>
          }
        >
          {isNew ? (
            <DetailSection title="Start from" note="optional">
              <Select>
                <SelectTrigger className="w-full" aria-label="Start from">
                  <SelectValue placeholder="A project, paper or post you already have" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="jonz">Jonz</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Fills in the title, date, links and technologies from that page.</p>
            </DetailSection>
          ) : null}

          <DetailSection title="What it is">
            <textarea
              aria-label="Title"
              rows={1}
              value={rec.title}
              placeholder="What would you call it?"
              onChange={(e) => set("title", e.target.value)}
              className="field-sizing-content w-full resize-none bg-transparent text-xl leading-snug font-semibold tracking-tight outline-none placeholder:text-muted-foreground/50"
            />
            <Field label="One line" aside={<CharCount value={rec.line} max={LINE_MAX} />}>
              <Input value={rec.line} placeholder="What changed because of it?" onChange={(e) => set("line", e.target.value)} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Kind">
                <Select
                  value={rec.kind}
                  onValueChange={(v) => (v === "+" ? setKindOpen(true) : set("kind", v as KindId))}
                >
                  <SelectTrigger className="w-full" aria-label="Kind"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(KINDS).map(([id, k]) => (
                      <SelectItem key={id} value={id}>{k.label}</SelectItem>
                    ))}
                    <SelectSeparator />
                    <SelectItem value="+"><Plus /> New kind</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Under">
                <Select value={rec.parent ?? "none"} onValueChange={(v) => set("parent", v === "none" ? undefined : v)}>
                  <SelectTrigger className="w-full" aria-label="Under"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{kind.career ? "Nothing, it's on the career line" : "Nothing, in my own time"}</SelectItem>
                    {jobs.map((j) => (
                      <SelectItem key={j.id} value={j.id}>{j.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={kind.career ? "Started" : "Finished"}>
                <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
                  <Select value={month || "none"} onValueChange={(v) => set("date", v === "none" ? year : `${year}-${v}`)}>
                    <SelectTrigger className="w-full" aria-label="Month"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No month</SelectItem>
                      {MONTHS.map((m, i) => (
                        <SelectItem key={m} value={String(i + 1).padStart(2, "0")}>{m}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    aria-label="Year"
                    inputMode="numeric"
                    defaultValue={year}
                    onChange={(e) => {
                      if (/^\d{4}$/.test(e.target.value)) set("date", month ? `${e.target.value}-${month}` : e.target.value);
                    }}
                    className="font-mono"
                  />
                </div>
              </Field>
              <Field label="Where" aside="optional">
                <Input value={rec.org ?? ""} placeholder="Company or school" onChange={(e) => set("org", e.target.value || undefined)} />
              </Field>
            </div>
          </DetailSection>

          <DetailSection
            title="The story"
            note={
              <span className={cn("font-mono text-[11px] tabular-nums", count > STORY_MAX && "text-amber-600 dark:text-amber-400")}>
                {count} / {STORY_MAX} words
              </span>
            }
          >
            {kind.parts.map((k) =>
              k === CHANGE ? (
                <Field key={k} label={k} aside="before and after">
                  <div className="flex flex-col gap-2">
                    {diff.map((d, i) => (
                      <div key={i} className="overflow-hidden rounded-md border border-input font-mono text-base md:text-sm">
                        {(["before", "after"] as const).map((side) => (
                          <label
                            key={side}
                            className={cn(
                              "flex items-center gap-3 px-3",
                              side === "before" ? "bg-red-500/10 text-red-700 dark:text-red-300" : "bg-brand/10 text-brand",
                            )}
                          >
                            <span aria-hidden>{side === "before" ? "-" : "+"}</span>
                            <input
                              aria-label={side}
                              value={d[side]}
                              placeholder={side === "before" ? "how it was" : "how it is now"}
                              onChange={(e) => setDiff((all) => all.map((x, j) => (j === i ? { ...x, [side]: e.target.value } : x)))}
                              className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-current/50"
                            />
                          </label>
                        ))}
                      </div>
                    ))}
                    <Button variant="ghost" size="sm" className="self-start" onClick={() => setDiff((d) => [...d, { before: "", after: "" }])}>
                      <Plus /> Another change
                    </Button>
                  </div>
                </Field>
              ) : (
                <Field key={k} label={k}>
                  <Textarea
                    rows={2}
                    value={parts[k] ?? ""}
                    onChange={(e) => setParts((p) => ({ ...p, [k]: e.target.value }))}
                    className="min-h-16 resize-none leading-relaxed"
                  />
                </Field>
              ),
            )}
            <p className="text-xs text-muted-foreground">Leave a part empty and the site skips it.</p>
          </DetailSection>

          <DetailSection
            title="Proof"
            note={<span className="flex items-center gap-2"><Tick on={Boolean(rec.links)} /> {rec.links ? "checkable" : "own account"}</span>}
          >
            {(rec.links ?? []).map((l) => (
              <div key={l} className="flex items-center gap-2 rounded-md border border-input px-3 py-2 text-sm">
                <Link2 className="size-4 shrink-0 text-muted-foreground" />
                <span className="flex-1">{l}</span>
                <span className="font-mono text-xs text-brand">works, checked today</span>
              </div>
            ))}
            {rec.page ? (
              <div className="flex items-center gap-2 rounded-md border border-input py-1 pr-1 pl-3 text-sm">
                <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  {rec.page}
                  <span className="block text-xs text-muted-foreground">Your own post, so it adds detail but isn&apos;t proof.</span>
                </span>
                <Button size="icon" variant="ghost" aria-label="Remove" onClick={() => set("page", undefined)}><X /></Button>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm"><Plus /> Add a link</Button>
              <Button variant="outline" size="sm"><UserCheck /> Ask someone to confirm</Button>
            </div>
          </DetailSection>

          <DetailSection title="Finding it" note="search, filters and the chat">
            <Field label="Technologies">
              <TagPicker
                value={rec.stack ?? []}
                onChange={(stack) => set("stack", stack)}
                options={["Python", "kdb+", "Next.js", "Supabase"].map((name) => ({ name, iconUrl: null }))}
                placeholder="Search technologies or type a new one"
              />
            </Field>
            <Field label="Other words people might use" aside="only the chat sees these">
              <TagPicker value={keywords} onChange={setKeywords} options={[]} placeholder="Type a word and press Enter" />
            </Field>
          </DetailSection>
        </EditorColumns>
      </EditorTab>

      <EditorTab value="settings">
        <EditorColumns>
          <DetailSection title="Publish">
            <Segmented
              className="flex w-full [&>button]:flex-1 sm:max-w-sm"
              value={status}
              onChange={setStatus}
              options={[
                { value: "draft", label: "Draft" },
                { value: "published", label: "Published" },
                { value: "archived", label: "Archived" },
              ]}
            />
          </DetailSection>
        </EditorColumns>
      </EditorTab>
      <NewKind open={kindOpen} onOpenChange={setKindOpen} />
    </EditorShell>
  );
}

/** Adding a kind: a name, whether it belongs on the career line, and the parts its story has. */
function NewKind({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [name, setName] = React.useState("Talk");
  const [career, setCareer] = React.useState(false);
  const [parts, setParts] = React.useState(["what it was about", "who it was for", "how it went"]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New kind</DialogTitle>
          <DialogDescription>Every record of this kind gets these parts to fill in.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Parts of the story">
            <div className="flex flex-col gap-2">
              {parts.map((p, i) => (
                <div key={i} className="flex gap-1">
                  <Input
                    aria-label={`Part ${i + 1}`}
                    value={p}
                    onChange={(e) => setParts((all) => all.map((x, j) => (j === i ? e.target.value : x)))}
                    className="font-mono"
                  />
                  <Button size="icon" variant="ghost" aria-label={`Remove part ${i + 1}`} onClick={() => setParts((all) => all.filter((_, j) => j !== i))}>
                    <X />
                  </Button>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="ghost" onClick={() => setParts((all) => [...all, ""])}><Plus /> Text part</Button>
                <Button size="sm" variant="ghost" onClick={() => setParts((all) => [...all, CHANGE])}><Plus /> Before and after</Button>
              </div>
            </div>
          </Field>
          <label className="flex items-start gap-3 text-sm">
            <Switch checked={career} onCheckedChange={setCareer} className="mt-0.5" />
            <span>
              Belongs on the career line
              <span className="block text-xs text-muted-foreground">For jobs and degrees. Leave it off for things you did or made.</span>
            </span>
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => onOpenChange(false)}>Add kind</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
