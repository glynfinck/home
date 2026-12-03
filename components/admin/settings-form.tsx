"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import {
  DetailSection,
  DraftBanner,
  EditorHeader,
  EditorShell,
  EditorTab,
  Field,
  useLocalDraft,
  useShortcuts,
  useTabParam,
  useUnsavedGuard,
} from "@/components/admin/editor-shell";
import {
  MdxToolbar,
  MdxWriter,
  useMdxWriter,
  wordCount,
  type WriterMode,
} from "@/components/admin/mdx-writer";
import { ResumeUploadField } from "@/components/admin/upload-fields";
import { saveAllSettings } from "@/lib/actions/admin";
import type {
  ProfileFact,
  ProfileSettings,
  SeoSettings,
  SocialLink,
  TimelineEntry,
} from "@/lib/settings";
import { cn } from "@/lib/utils";

type SettingsValues = {
  profile: ProfileSettings;
  social_links: SocialLink[];
  seo: SeoSettings;
};

type Tab = "about" | "facts" | "profile" | "links" | "seo";

const TABS: { value: Tab; label: string }[] = [
  { value: "about", label: "About page" },
  { value: "facts", label: "Facts" },
  { value: "profile", label: "Profile" },
  { value: "links", label: "Links" },
  { value: "seo", label: "SEO" },
];

const FACTS_MAX = 10;

/**
 * Site settings, in the same editor as posts and projects: the About page's
 * text in the MDX writer with its preview beside it, then tabs for the
 * whoami facts, the profile, social links and SEO. One Save
 * writes all of it.
 */
export function SettingsEditor({
  initial,
  charts,
  papers,
}: {
  initial: SettingsValues;
  charts: { slug: string; title: string }[];
  papers: { slug: string; title: string }[];
}) {
  const router = useRouter();
  const [values, setValues] = React.useState<SettingsValues>(initial);
  const [saved, setSaved] = React.useState<SettingsValues>(initial);
  const [tab, setTab] = useTabParam(TABS.map((t) => t.value), "about");
  const [mode, setMode] = React.useState<WriterMode>("split");
  const [pending, startTransition] = React.useTransition();

  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const draft = useLocalDraft("admin-draft:settings", values, saved);

  const setProfile = React.useCallback(
    <K extends keyof ProfileSettings>(key: K, value: ProfileSettings[K]) =>
      setValues((v) => ({ ...v, profile: { ...v.profile, [key]: value } })),
    [],
  );

  const writer = useMdxWriter({
    value: values.profile.about,
    onChange: (about) => setProfile("about", about),
    charts,
    papers,
    milestones: true,
  });

  function save() {
    // Half-filled rows are dropped rather than blocking the save.
    const next: SettingsValues = {
      profile: {
        ...values.profile,
        facts: values.profile.facts.filter((f) => f.key.trim() && f.value.trim()),
        timeline: values.profile.timeline.filter((t) => t.when.trim() && t.text.trim()),
      },
      social_links: values.social_links.filter((l) => l.label.trim() && l.url.trim()),
      seo: values.seo,
    };
    startTransition(async () => {
      const result = await saveAllSettings(next);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setValues(next);
      setSaved(next);
      toast.success("Settings saved, live now");
      router.refresh();
    });
  }

  useShortcuts({
    s: () => save(),
    "\\": () => setMode((m) => (m === "split" ? "write" : "split")),
  });

  const words = wordCount(values.profile.about);

  return (
    <EditorShell
      label="Settings editor"
      tabs={TABS}
      tab={tab}
      onTabChange={setTab}
      header={
        <EditorHeader
          backHref="/admin"
          backLabel="admin"
          dirty={dirty}
          savedNote="saved"
          viewHref="/about"
          viewLabel="View About page"
          onSave={save}
          saving={pending}
          saveLabel="Save settings"
          saveShortLabel="Save"
        />
      }
      toolbar={
        tab === "about" ? (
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
      <EditorTab value="about" scroll={false}>
        <MdxWriter
          writer={writer}
          mode={mode}
          placeholder={
            'Your story in MDX. Put <Milestone when="2017">…</Milestone> where each timeline entry belongs. Empty falls back to the bio.'
          }
          sourceHeader={
            <div className="px-4 pt-6 pb-2 sm:px-6">
              <p className="font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
                glyn.dev/about
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Type / at the start of a line to insert a milestone, figure, countdown or chart.
                Each{" "}
                <code className="font-mono text-xs">{'<Milestone when="2023">…</Milestone>'}</code>{" "}
                line is a timeline entry, drawn beside the story and lit when the reader gets to it.
                A date after today shows as next.
              </p>
            </div>
          }
          previewHeader={
            <div className="mb-8 not-prose">
              <h1 className="text-3xl font-semibold tracking-tight">
                {values.profile.name || "Name"}
              </h1>
              {values.profile.headline ? (
                <p className="mt-1 text-lg text-muted-foreground">{values.profile.headline}</p>
              ) : null}
            </div>
          }
        />
      </EditorTab>

      <EditorTab value="facts">
        <div className="max-w-2xl px-4 sm:px-6">
          <DetailSection
            title="whoami facts"
            note={`${values.profile.facts.length} / ${FACTS_MAX}`}
          >
            <p className="text-sm text-muted-foreground">
              The block beside the story. Empty falls back to name, location and email.
            </p>
            <Rows
              items={values.profile.facts}
              max={FACTS_MAX}
              blank={{ key: "", value: "" }}
              onChange={(facts) => setProfile("facts", facts)}
              addLabel="Add fact"
              render={(fact, update) => (
                <>
                  <Input
                    aria-label="Key"
                    value={fact.key}
                    maxLength={16}
                    placeholder="role"
                    onChange={(e) => update({ key: e.target.value })}
                    className="w-28 shrink-0 font-mono"
                  />
                  <Input
                    aria-label="Value"
                    value={fact.value}
                    placeholder="Senior Systems Developer, CC&L"
                    onChange={(e) => update({ value: e.target.value })}
                    className="min-w-0 flex-1"
                  />
                </>
              )}
            />
          </DetailSection>
        </div>
      </EditorTab>

      <EditorTab value="profile">
        <div className="max-w-2xl px-4 sm:px-6">
          <DetailSection title="Who">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name">
                <Input
                  value={values.profile.name}
                  onChange={(e) => setProfile("name", e.target.value)}
                />
              </Field>
              <Field label="Location">
                <Input
                  value={values.profile.location}
                  onChange={(e) => setProfile("location", e.target.value)}
                />
              </Field>
            </div>
            <Field label="Headline">
              <Input
                value={values.profile.headline}
                onChange={(e) => setProfile("headline", e.target.value)}
              />
            </Field>
            <Field label="Bio" aside="the home page's subtext">
              <Textarea
                value={values.profile.bio}
                onChange={(e) => setProfile("bio", e.target.value)}
                rows={3}
              />
            </Field>
          </DetailSection>
          <DetailSection title="Contact">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Email">
                <Input
                  type="email"
                  value={values.profile.email}
                  onChange={(e) => setProfile("email", e.target.value)}
                />
              </Field>
              <Field label="Time zone" aside="footer clock">
                <Input
                  value={values.profile.timezone}
                  placeholder="Europe/London"
                  onChange={(e) => setProfile("timezone", e.target.value)}
                  className="font-mono"
                />
              </Field>
            </div>
            <Field label="Resume" aside="PDF; shows a download button">
              <ResumeUploadField
                value={values.profile.resume_url}
                onChange={(url) => setProfile("resume_url", url)}
              />
            </Field>
          </DetailSection>
        </div>
      </EditorTab>

      <EditorTab value="links">
        <div className="max-w-2xl px-4 sm:px-6">
          <DetailSection title="Social links" note="footer, home and About">
            <Rows
              items={values.social_links}
              blank={{ label: "", url: "", icon: undefined }}
              onChange={(social_links) => setValues((v) => ({ ...v, social_links }))}
              addLabel="Add link"
              wrap
              render={(link, update) => (
                <>
                  <Input
                    aria-label="Label"
                    value={link.label}
                    placeholder="Label"
                    onChange={(e) => update({ label: e.target.value })}
                    className="w-full sm:w-28"
                  />
                  <Input
                    aria-label="URL"
                    value={link.url}
                    placeholder="https://…"
                    onChange={(e) => update({ url: e.target.value })}
                    className="min-w-0 flex-1"
                  />
                  <Select
                    value={link.icon ?? "none"}
                    onValueChange={(icon) =>
                      update({ icon: icon === "none" ? undefined : icon })
                    }
                  >
                    <SelectTrigger aria-label="Icon" className="w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ICON_OPTIONS.map((icon) => (
                        <SelectItem key={icon} value={icon}>
                          {icon}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </>
              )}
            />
          </DetailSection>
        </div>
      </EditorTab>

      <EditorTab value="seo">
        <div className="max-w-2xl px-4 sm:px-6">
          <SeoFields
            seo={values.seo}
            onChange={(seo) => setValues((v) => ({ ...v, seo }))}
          />
        </div>
      </EditorTab>
    </EditorShell>
  );
}

const ICON_OPTIONS = ["github", "linkedin", "x", "mail", "none"] as const;

/**
 * An editable list: one row per item with move up/down and remove, and an
 * add button. Used for facts and social links.
 */
function Rows<T>({
  items,
  blank,
  max,
  onChange,
  render,
  addLabel,
  addAtTop = false,
  wrap = false,
}: {
  items: T[];
  blank: T;
  max?: number;
  onChange: (items: T[]) => void;
  render: (item: T, update: (patch: Partial<T>) => void) => React.ReactNode;
  addLabel: string;
  addAtTop?: boolean;
  wrap?: boolean;
}) {
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };
  const full = max !== undefined && items.length >= max;
  const add = (
    <Button
      variant="outline"
      size="sm"
      disabled={full}
      onClick={() => onChange(addAtTop ? [blank, ...items] : [...items, blank])}
      className="self-start"
    >
      <Plus /> {addLabel}
    </Button>
  );
  return (
    <div className="flex flex-col gap-2">
      {addAtTop ? add : null}
      {items.map((item, i) => (
        <div
          key={i}
          className={cn("flex items-start gap-2", wrap && "max-sm:flex-wrap")}
        >
          {render(item, (patch) =>
            onChange(items.map((it, j) => (j === i ? { ...it, ...patch } : it))),
          )}
          <div className="flex shrink-0 items-center">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Move up"
              disabled={i === 0}
              onClick={() => move(i, i - 1)}
              className="size-9 max-sm:hidden"
            >
              <ArrowUp />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Move down"
              disabled={i === items.length - 1}
              onClick={() => move(i, i + 1)}
              className="size-9 max-sm:hidden"
            >
              <ArrowDown />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Remove"
              onClick={() => onChange(items.filter((_, j) => j !== i))}
              className="size-9"
            >
              <X />
            </Button>
          </div>
        </div>
      ))}
      {addAtTop ? null : add}
    </div>
  );
}

function SeoFields({
  seo,
  onChange,
}: {
  seo: SeoSettings;
  onChange: (seo: SeoSettings) => void;
}) {
  const set = (key: keyof SeoSettings, value: string) => onChange({ ...seo, [key]: value });
  return (
    <>
      <DetailSection title="Defaults" note="every page">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Default title">
            <Input
              value={seo.default_title}
              onChange={(e) => set("default_title", e.target.value)}
            />
          </Field>
          <Field label="Title template">
            <Input
              value={seo.title_template}
              placeholder="%s · glyn.dev"
              onChange={(e) => set("title_template", e.target.value)}
              className="font-mono"
            />
          </Field>
        </div>
        <Field label="Description">
          <Textarea
            value={seo.description}
            onChange={(e) => set("description", e.target.value)}
            rows={2}
          />
        </Field>
        <Field label="Canonical URL">
          <Input
            value={seo.url}
            onChange={(e) => set("url", e.target.value)}
            className="font-mono"
          />
        </Field>
      </DetailSection>
      <DetailSection title="Search result preview">
        <div className="rounded-md border border-border/70 bg-background p-3">
          <p className="truncate font-mono text-xs text-muted-foreground">
            {seo.url.replace(/^https?:\/\//, "") || "glyn.dev"}
          </p>
          <p className="mt-0.5 truncate text-[17px] text-[#1a0dab] dark:text-[#8ab4f8]">
            {seo.default_title || "Untitled"}
          </p>
          <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-muted-foreground">
            {seo.description || "No description."}
          </p>
          <p className="mt-2 font-mono text-[11px] text-muted-foreground">
            a post&apos;s tab reads:{" "}
            <span className="text-foreground">
              {(seo.title_template || "%s").replace("%s", "Post title")}
            </span>
          </p>
        </div>
      </DetailSection>
    </>
  );
}

export type { ProfileFact, TimelineEntry };
