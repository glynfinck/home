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
  EditorColumns,
  EditorHeader,
  EditorShell,
  EditorTab,
  Field,
  LivePreview,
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
import { CommandLine } from "@/components/site/command-line";
import { GitHubIcon, LinkedInIcon, XIcon } from "@/components/site/social-icons";
import { SITE_COMMANDS } from "@/lib/commands";
import { saveAllSettings } from "@/lib/actions/admin";
import {
  profileFacts,
  type ProfileFact,
  type ProfileSettings,
  type SeoSettings,
  type SocialLink,
  type TimelineEntry,
} from "@/lib/settings";
import { cn } from "@/lib/utils";

type SettingsValues = {
  profile: ProfileSettings;
  social_links: SocialLink[];
  seo: SeoSettings;
};

type Tab = "about" | "timeline" | "profile" | "links" | "seo";

const TABS: { value: Tab; label: string }[] = [
  { value: "about", label: "About page" },
  { value: "timeline", label: "Facts & timeline" },
  { value: "profile", label: "Profile" },
  { value: "links", label: "Links" },
  { value: "seo", label: "SEO" },
];

const FACTS_MAX = 10;
const TIMELINE_MAX = 20;

/**
 * Site settings, in the same editor as posts and projects: the About page's
 * text in the MDX writer with its preview beside it, then tabs for the
 * whoami facts and timeline, the profile, social links and SEO. One Save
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
            'Your story in MDX. Start each part with <When at="2017" title="…" /> so the timeline follows it. Empty falls back to the bio.'
          }
          sourceHeader={
            <div className="px-4 pt-6 pb-2 sm:px-6">
              <p className="font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
                glyn.dev/about
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Type / at the start of a line to insert a figure, countdown or chart.
                A <code className="font-mono text-xs">{'<When at="2023" title="…" />'}</code>{" "}
                line starts a part of the story; timeline entries attach to it by year.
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

      <EditorTab value="timeline">
        <EditorColumns
          split="rail"
          sideFirst
          sideClassName="bg-background"
          side={<WhoamiPreview profile={values.profile} />}
        >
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
          <DetailSection
            title="Timeline"
            note={`${values.profile.timeline.length} / ${TIMELINE_MAX}`}
          >
            <p className="text-sm text-muted-foreground">
              Newest first. The text is MDX, so links and{" "}
              <code className="font-mono text-xs">{"<Countdown />"}</code>{" "}
              work. A date
              after today shows as next, and the page&apos;s ending runs into it.
            </p>
            <Rows
              items={values.profile.timeline}
              max={TIMELINE_MAX}
              blank={{ when: "", text: "" }}
              addAtTop
              onChange={(timeline) => setProfile("timeline", timeline)}
              addLabel="Add entry"
              render={(entry, update) => (
                <>
                  <Input
                    aria-label="When"
                    value={entry.when}
                    maxLength={32}
                    placeholder="Mar 2027"
                    onChange={(e) => update({ when: e.target.value })}
                    className="w-28 shrink-0 font-mono"
                  />
                  <Textarea
                    aria-label="What"
                    rows={1}
                    value={entry.text}
                    maxLength={280}
                    placeholder="Launched [Jonz](/projects/jonz)"
                    onChange={(e) => update({ text: e.target.value })}
                    className="field-sizing-content min-h-9 min-w-0 flex-1 resize-none py-1.5"
                  />
                </>
              )}
            />
          </DetailSection>
        </EditorColumns>
      </EditorTab>

      <EditorTab value="profile">
        <EditorColumns
          side={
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
          }
        >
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
        </EditorColumns>
      </EditorTab>

      <EditorTab value="links">
        <EditorColumns
          split="rail"
          sideFirst
          sideClassName="bg-background"
          side={<LinksPreview links={values.social_links} />}
        >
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
        </EditorColumns>
      </EditorTab>

      <EditorTab value="seo">
        <EditorColumns
          sideFirst
          sideClassName="bg-background"
          side={<SearchPreview seo={values.seo} />}
        >
          <SeoFields
            seo={values.seo}
            onChange={(seo) => setValues((v) => ({ ...v, seo }))}
          />
        </EditorColumns>
      </EditorTab>
    </EditorShell>
  );
}

const ICON_OPTIONS = ["github", "linkedin", "x", "mail", "none"] as const;

/**
 * An editable list: one row per item with move up/down and remove, and an
 * add button. Used for facts, the timeline and social links.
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
  );
}

/** How a search engine lists the site, from the defaults as they are typed. */
function SearchPreview({ seo }: { seo: SeoSettings }) {
  return (
    <LivePreview label="Search result" note="how a search lists the site" className="max-w-xl">
      <div className="rounded-md border border-border/70 bg-card p-3">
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
    </LivePreview>
  );
}

/**
 * The About page's `whoami` block as the facts are typed: the same mono list
 * at the width of the page's rail. Half-filled rows are left out, as they are
 * on save, and no facts at all falls back to name, location and email.
 */
function WhoamiPreview({ profile }: { profile: ProfileSettings }) {
  const facts = profileFacts({
    ...profile,
    facts: profile.facts.filter((f) => f.key.trim() && f.value.trim()),
  });
  return (
    <LivePreview label="whoami" note="beside the story on /about" className="max-w-[19rem]">
      {facts.length > 0 ? (
        <div className="font-mono text-sm">
          <CommandLine command={SITE_COMMANDS.about} className="text-sm text-foreground" />
          <dl className="mt-3 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
            {facts.map((fact, i) => (
              <div key={i} className="contents">
                <dt className="text-muted-foreground">{fact.key}</dt>
                <dd className="break-words">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nothing to show: add a fact, or a name, location or email on Profile.
        </p>
      )}
    </LivePreview>
  );
}

const HOME_ICONS = [
  { icon: "github", label: "GitHub", Icon: GitHubIcon },
  { icon: "linkedin", label: "LinkedIn", Icon: LinkedInIcon },
  { icon: "x", label: "X", Icon: XIcon },
] as const;

/**
 * Where the links show up: every one in the footer after rss, and the first
 * GitHub, LinkedIn and X link as icons on the home page.
 */
function LinksPreview({ links }: { links: SocialLink[] }) {
  const shown = links.filter((l) => l.label.trim() && l.url.trim());
  const icons = HOME_ICONS.filter(({ icon }) =>
    shown.some((l) => l.icon === icon || (icon === "x" && l.icon === "twitter")),
  );
  return (
    <LivePreview label="Live links" note="footer and home page">
      <p className="mb-2 text-sm text-muted-foreground">Footer</p>
      <div className="flex flex-wrap gap-x-4 gap-y-2 rounded-md border border-border/70 bg-card px-4 py-3 font-mono text-xs text-muted-foreground">
        <span>rss</span>
        {shown.map((link, i) => (
          <span key={i}>{link.label.toLowerCase()}</span>
        ))}
      </div>
      <p className="mt-5 mb-2 text-sm text-muted-foreground">Home page icons</p>
      {icons.length > 0 ? (
        <div className="flex items-center gap-1 text-muted-foreground">
          {icons.map(({ icon, label, Icon }) => (
            <span key={icon} title={label} className="rounded-md p-2">
              <Icon className="size-4" />
            </span>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          None: give a link the github, linkedin or x icon.
        </p>
      )}
    </LivePreview>
  );
}

export type { ProfileFact, TimelineEntry };
