import { unstable_cache } from "next/cache";

import { contentDb } from "@/lib/supabase/content";
import { safeRead } from "@/lib/data/util";
import {
  profileSettingsSchema,
  readChatSettings,
  seoSettingsSchema,
  socialLinksSchema,
  type ChatSettings,
  type ProfileSettings,
  type SeoSettings,
  type SocialLink,
} from "@/lib/settings";

export const CACHE_TAGS = {
  settings: "settings",
  projects: "projects",
  posts: "posts",
  research: "research",
  experience: "experience",
  tagKinds: "tag-kinds",
  charts: "charts",
  datasets: "datasets",
  github: "github",
  post: (slug: string) => `post:${slug}`,
  paper: (slug: string) => `paper:${slug}`,
  project: (slug: string) => `project:${slug}`,
  chart: (slug: string) => `chart:${slug}`,
  dataset: (slug: string) => `dataset:${slug}`,
} as const;

/**
 * Every list-level tag. Each per-slug cache entry also carries its list tag
 * (`post:x` is tagged `posts` too), so expiring these expires everything.
 */
export const ALL_CACHE_TAGS = [
  CACHE_TAGS.settings,
  CACHE_TAGS.projects,
  CACHE_TAGS.posts,
  CACHE_TAGS.research,
  CACHE_TAGS.experience,
  CACHE_TAGS.tagKinds,
  CACHE_TAGS.charts,
  CACHE_TAGS.datasets,
  CACHE_TAGS.github,
] as const;

const getRawSettingsCached = unstable_cache(
  async (): Promise<Record<string, unknown>> => {
    const { data, error } = await contentDb
      .from("site_settings")
      .select("key, value");

    if (error) throw error;

    return Object.fromEntries(data.map((row) => [row.key, row.value]));
  },
  ["site-settings"],
  { tags: [CACHE_TAGS.settings], revalidate: 3600 },
);

const getRawSettings = () =>
  safeRead("site_settings", getRawSettingsCached, {} as Record<string, unknown>);

export async function getProfileSettings(): Promise<ProfileSettings> {
  const settings = await getRawSettings();
  const parsed = profileSettingsSchema.safeParse(settings.profile ?? {});
  return parsed.success ? parsed.data : profileSettingsSchema.parse({});
}

export async function getSocialLinks(): Promise<SocialLink[]> {
  const settings = await getRawSettings();
  const parsed = socialLinksSchema.safeParse(settings.social_links ?? []);
  return parsed.success ? parsed.data : [];
}

export async function getSeoSettings(): Promise<SeoSettings> {
  const settings = await getRawSettings();
  const parsed = seoSettingsSchema.safeParse(settings.seo ?? {});
  return parsed.success ? parsed.data : seoSettingsSchema.parse({});
}

/**
 * For drawing the chat's button. Whether a question is answered is decided on
 * the setting as it is that moment (lib/chat/limits.ts), not on this copy.
 */
export async function getChatSettings(): Promise<ChatSettings> {
  return readChatSettings((await getRawSettings()).chat);
}
