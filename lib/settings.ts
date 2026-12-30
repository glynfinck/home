import { z } from "zod";

/** Typed shapes for the jsonb values in `site_settings`. */

/** One line of the About page's `whoami` block: `based  London, England`. */
export const profileFactSchema = z.object({
  key: z.string().trim().min(1).max(16),
  value: z.string().trim().min(1).max(160),
});
export type ProfileFact = z.infer<typeof profileFactSchema>;

/** One stop on the About page's timeline, newest first. */
export const timelineEntrySchema = z.object({
  when: z.string().trim().min(1).max(32),
  text: z.string().trim().min(1).max(280),
});
export type TimelineEntry = z.infer<typeof timelineEntrySchema>;

export const profileSettingsSchema = z.object({
  name: z.string().default("Glyn Finck"),
  headline: z.string().default(""),
  // Short hero subtext (plain text).
  bio: z.string().default(""),
  // Long-form About page body, rendered as MDX. Falls back to `bio` if empty.
  about: z.string().default(""),
  location: z.string().default(""),
  // IANA zone for the footer clock ("London 14:32"). The clock is labelled
  // with the first part of `location`.
  timezone: z.string().default("Europe/London"),
  email: z.string().default(""),
  resume_url: z.string().default(""),
  // The About page's `whoami` block. Empty falls back to name, location and
  // email, so the block is never blank.
  facts: z.array(profileFactSchema).max(10).default([]),
  // The About page's timeline, newest first. Hidden when empty.
  timeline: z.array(timelineEntrySchema).max(20).default([]),
});
export type ProfileSettings = z.infer<typeof profileSettingsSchema>;

/**
 * The facts to show: the configured ones, or a default built from the fields
 * the profile already has.
 */
export function profileFacts(profile: ProfileSettings): ProfileFact[] {
  if (profile.facts.length > 0) return profile.facts;
  return [
    { key: "name", value: profile.name },
    { key: "based", value: profile.location },
    { key: "contact", value: profile.email },
  ].filter((fact) => fact.value);
}

export const socialLinkSchema = z.object({
  label: z.string(),
  url: z.string(),
  icon: z.string().optional(),
});
export const socialLinksSchema = z.array(socialLinkSchema).default([]);
export type SocialLink = z.infer<typeof socialLinkSchema>;

export const seoSettingsSchema = z.object({
  title_template: z.string().default("%s · glyn.dev"),
  default_title: z.string().default("glyn.dev"),
  description: z.string().default(""),
  url: z.string().default("https://glyn.dev"),
});
export type SeoSettings = z.infer<typeof seoSettingsSchema>;

/** The models the chat can use, with what they cost in dollars per million tokens. */
export const CHAT_MODELS = {
  "anthropic/claude-sonnet-5.6": { name: "Sonnet 5.6", read: 2, cacheRead: 0.1, cacheWrite: 2.5, write: 10 },
  "anthropic/claude-haiku-5.5": { name: "Haiku 5.5", read: 0.1, cacheRead: 0.01, cacheWrite: 0.125, write: 0.5 },
} as const;
export type ChatModel = keyof typeof CHAT_MODELS;

const dollars = (name: string, min: number, max: number) =>
  z.number().min(min, `${name} must be at least ${min}`).max(max, `${name} can be ${max} at most`);
const limit = (name: string, min: number, max: number) => dollars(name, min, max).int(`${name} must be a whole number`);

/** Accounts and repositories on GitHub are the same in capitals or not. */
const githubAccount = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{0,38}$/, "A GitHub account is letters, digits and dashes");

/** The visitor chat: who it is open to, and what stops anyone running up its bill. */
export const chatSettingsSchema = z.object({
  /** `me` is for trying it: only the admin sees it, or gets an answer. */
  open: z.enum(["off", "me", "everyone"]).default("me"),
  model: z.enum(Object.keys(CHAT_MODELS) as [ChatModel, ...ChatModel[]]).default("anthropic/claude-sonnet-5.6"),
  question_length: limit("The longest question", 100, 2000).default(500),
  per_conversation: limit("One conversation", 1, 50).default(15),
  per_person: limit("One visitor's day", 1, 200).default(20),
  per_day: limit("Everyone's day", 1, 2000).default(100),
  /** Dollars a day, and over the last 30 days. */
  day_spend: dollars("Spend in a day", 0.2, 50).default(2),
  month_spend: dollars("Spend in a month", 0.2, 500).default(20),
  /** Whose public repositories it may read, and which of them it may not. */
  github_accounts: z.array(githubAccount).max(10, "At most 10 GitHub accounts").default(["glynfinck", "jonzapp"]),
  github_leave_out: z.array(z.string().trim().toLowerCase().max(140)).max(300).default([]),
});
export type ChatSettings = z.infer<typeof chatSettingsSchema>;

/** Settings nobody can read right are not a reason to open the chat. */
export function readChatSettings(value: unknown): ChatSettings {
  const parsed = chatSettingsSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : chatSettingsSchema.parse({ open: "off" });
}

export const SETTINGS_KEYS = {
  profile: profileSettingsSchema,
  social_links: socialLinksSchema,
  seo: seoSettingsSchema,
  chat: chatSettingsSchema,
} as const;
