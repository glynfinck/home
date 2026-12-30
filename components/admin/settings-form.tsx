"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Plus, RefreshCw, X } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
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
import { checkGithub, saveAllSettings } from "@/lib/actions/admin";
import type { AdminGitHub } from "@/lib/data/admin";
import {
  CHAT_MODELS,
  profileFacts,
  type ChatModel,
  type ChatSettings,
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
  chat: ChatSettings;
};

type Tab = "about" | "facts" | "profile" | "links" | "seo" | "chat";

const TABS: { value: Tab; label: string }[] = [
  { value: "about", label: "About page" },
  { value: "facts", label: "Facts" },
  { value: "profile", label: "Profile" },
  { value: "links", label: "Links" },
  { value: "seo", label: "SEO" },
  { value: "chat", label: "Chat" },
];

const FACTS_MAX = 10;

/**
 * Site settings, in the same editor as posts and projects: the About page's
 * text in the MDX writer with its preview beside it, then tabs for the
 * whoami facts, the profile, social links, SEO and the visitor chat. One Save
 * writes all of it.
 */
export function SettingsEditor({
  initial,
  github,
  charts,
  papers,
}: {
  initial: SettingsValues;
  /** What the chat has of GitHub. */
  github: AdminGitHub;
  charts: { slug: string; title: string }[];
  papers: { slug: string; title: string }[];
}) {
  const router = useRouter();
  const [values, setValues] = React.useState<SettingsValues>(initial);
  const [saved, setSaved] = React.useState<SettingsValues>(initial);
  const [tab, setTab] = useTabParam(TABS.map((t) => t.value), "about");
  const [mode, setMode] = React.useState<WriterMode>("split");
  const [pending, startTransition] = React.useTransition();
  const [checking, startChecking] = React.useTransition();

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

  function checkRepos() {
    startChecking(async () => {
      const result = await checkGithub();
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
      router.refresh();
    });
  }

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
      chat: values.chat,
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
      if (next.chat.github_accounts.join() !== saved.chat.github_accounts.join()) checkRepos();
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

      <EditorTab value="chat">
        <ChatFields chat={values.chat} onChange={(chat) => setValues((v) => ({ ...v, chat }))}>
          <ChatRepos
            chat={values.chat}
            onChange={(chat) => setValues((v) => ({ ...v, chat }))}
            github={github}
            checking={checking}
            onCheck={checkRepos}
          />
        </ChatFields>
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

const OPEN_TO: { value: ChatSettings["open"]; label: string; about: string }[] = [
  { value: "off", label: "Nobody", about: "The button is gone and every question is refused, from the moment you save." },
  { value: "me", label: "Only me", about: "The button shows when you are signed in here. Visitors see nothing." },
  { value: "everyone", label: "Everyone", about: "The button is on every public page." },
];

type ChatNumber = Exclude<keyof ChatSettings, "open" | "model" | "github_accounts" | "github_leave_out">;

/** Who the chat is open to, what answers, and what stops anyone running up its bill. */
function ChatFields({
  chat,
  onChange,
  children,
}: {
  chat: ChatSettings;
  onChange: (chat: ChatSettings) => void;
  children: React.ReactNode;
}) {
  const number = (key: ChatNumber, label: string, aside: string) => (
    <Field label={label} aside={aside}>
      <NumberInput
        value={chat[key]}
        dollars={key.endsWith("_spend")}
        onChange={(value) => onChange({ ...chat, [key]: value })}
      />
    </Field>
  );
  const { read, write } = CHAT_MODELS[chat.model];
  return (
    <EditorColumns
      side={
        <DetailSection title="Limits" note="checked before the AI is asked">
          <div className="grid gap-4 sm:grid-cols-2">
            {number("question_length", "Longest question", "characters")}
            {number("per_conversation", "One conversation", "questions")}
            {number("per_person", "One visitor", "questions a day")}
            {number("per_day", "Everyone together", "questions a day")}
            {number("day_spend", "Spend in a day", "dollars")}
            {number("month_spend", "Spend in a month", "dollars")}
          </div>
          <p className="text-sm text-muted-foreground">
            At a limit the chat shows how to reach you, and still lists and opens your records. Days start at
            midnight UTC. You are not held to the number for one visitor.
          </p>
        </DetailSection>
      }
    >
      <DetailSection title="Open to">
        <Field label="Who can use the chat">
          <Select
            value={chat.open}
            onValueChange={(open) => onChange({ ...chat, open: open as ChatSettings["open"] })}
          >
            <SelectTrigger aria-label="Who can use the chat" className="w-full sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OPEN_TO.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <p className="text-sm text-muted-foreground">{OPEN_TO.find((o) => o.value === chat.open)?.about}</p>
      </DetailSection>
      <DetailSection title="Answers">
        <Field label="Model" aside={`$${read} read, $${write} written, per million tokens`}>
          <Select value={chat.model} onValueChange={(model) => onChange({ ...chat, model: model as ChatModel })}>
            <SelectTrigger aria-label="Model" className="w-full sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(CHAT_MODELS).map(([id, model]) => (
                <SelectItem key={id} value={id}>
                  {model.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </DetailSection>
      {children}
    </EditorColumns>
  );
}

/** Whose public repositories the chat reads, and a switch for each of them. */
function ChatRepos({
  chat,
  onChange,
  github: { repos, checked, problem },
  checking,
  onCheck,
}: {
  chat: ChatSettings;
  onChange: (chat: ChatSettings) => void;
  github: AdminGitHub;
  checking: boolean;
  onCheck: () => void;
}) {
  const out = chat.github_leave_out;
  const on = repos.filter((r) => !out.includes(r.full_name.toLowerCase())).length;
  return (
    <DetailSection title="Public code" note={repos.length > 0 ? `${on} of ${repos.length} on` : undefined}>
      <Field label="GitHub accounts" aside="yours and your organizations'">
        <AccountsInput
          value={chat.github_accounts}
          onChange={(github_accounts) => onChange({ ...chat, github_accounts })}
        />
      </Field>
      <p className="text-sm text-muted-foreground">
        The chat reads the README of each repository, and opens its files when a question needs them. Private
        repositories never get here: GitHub is asked without signing in.
      </p>
      {repos.length > 0 ? (
        <ul aria-label="Repositories" className="max-h-96 divide-y divide-border/70 overflow-y-auto rounded-md border border-border/70">
          {repos.map(({ full_name, description, linked, archived }) => {
            const name = full_name.toLowerCase();
            const about = [linked && "linked from the site", archived && "archived", description].filter(Boolean).join(", ");
            return (
              <li key={name}>
                <label className="flex min-h-11 items-center justify-between gap-4 px-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-mono text-sm">{full_name}</span>
                    {about ? <span className="block truncate text-xs text-muted-foreground">{about}</span> : null}
                  </span>
                  <Switch
                    aria-label={`The chat reads ${full_name}`}
                    checked={!out.includes(name)}
                    onCheckedChange={(checked) =>
                      onChange({ ...chat, github_leave_out: checked ? out.filter((o) => o !== name) : [...out, name] })
                    }
                  />
                </label>
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="button" variant="outline" onClick={onCheck} disabled={checking} className="max-md:h-11">
          {checking ? <Spinner /> : <RefreshCw />}
          {checking ? "Checking…" : "Check GitHub now"}
        </Button>
        <p className="min-w-0 flex-1 basis-56 text-sm text-muted-foreground">
          {problem ??
            (checked
              ? `Checked ${new Date(checked).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC. It runs every hour.`
              : "Not checked yet. It runs every hour.")}
        </p>
      </div>
    </DetailSection>
  );
}

/** Names with commas or spaces between them, as they are typed. */
function AccountsInput({
  id,
  value,
  onChange,
}: {
  /** From the Field around it, for its label. */
  id?: string;
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const [text, setText] = React.useState<string>();
  return (
    <Input
      id={id}
      value={text ?? value.join(", ")}
      placeholder="glynfinck, jonzapp"
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      onChange={(event) => {
        setText(event.target.value);
        onChange([...new Set(event.target.value.toLowerCase().split(/[\s,]+/).filter(Boolean))]);
      }}
      onBlur={() => setText(undefined)}
      className="font-mono"
    />
  );
}

/** A number that can be empty while it is being retyped. Leaving it empty puts the last one back. */
function NumberInput({
  id,
  value,
  dollars,
  onChange,
}: {
  /** From the Field around it, for its label. */
  id?: string;
  value: number;
  dollars: boolean;
  onChange: (value: number) => void;
}) {
  const [text, setText] = React.useState<string>();
  return (
    <Input
      id={id}
      type="number"
      inputMode={dollars ? "decimal" : "numeric"}
      min={0}
      step={dollars ? 0.5 : 1}
      value={text ?? value}
      onChange={(event) => {
        setText(event.target.value);
        const next = event.target.valueAsNumber;
        if (next >= 0) onChange(dollars ? next : Math.round(next));
      }}
      onBlur={() => setText(undefined)}
      className="font-mono"
    />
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
