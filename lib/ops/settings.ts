import "server-only";

import { z } from "zod";

import { adminGetSettings } from "@/lib/data/admin";
import { CACHE_TAGS } from "@/lib/data/settings";
import { syncGitHub } from "@/lib/github-sync";
import {
  chatSettingsSchema,
  profileSettingsSchema,
  readChatSettings,
  seoSettingsSchema,
  socialLinkSchema,
  socialLinksSchema,
} from "@/lib/settings";
import { OpError, dbError, defineOp, firstIssue } from "@/lib/ops/define";
import type { Json } from "@/types/database";

/** An object schema with every field optional and no defaults, so leaving a field out keeps it. */
function patchOf<S extends z.ZodObject>(schema: S) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([key, field]) => [
      key,
      (field instanceof z.ZodDefault ? field.unwrap() : field) as z.ZodType,
    ]),
  );
  return z.object(shape).partial();
}

export const getSettings = defineOp({
  name: "get_settings",
  about:
    "Read the site settings: profile (name, headline, bio, the About page's MDX body, location, time zone, email, resume URL, whoami facts and timeline), social_links, seo and chat (who the visitor chat is open to, its model, its limits, and the GitHub accounts whose public repositories it reads)",
  effect: "read",
  permission: "admin:read",
  input: z.object({}),
  run: async ({ supabase }) => {
    const raw = await adminGetSettings(supabase);
    return {
      data: {
        profile: profileSettingsSchema.parse(raw.profile ?? {}),
        social_links: socialLinksSchema.parse(raw.social_links ?? []),
        seo: seoSettingsSchema.parse(raw.seo ?? {}),
        chat: readChatSettings(raw.chat),
      },
    };
  },
});

export const saveSettings = defineOp({
  name: "save_settings",
  about:
    "Change site settings. profile, seo and chat take only the fields that change (profile.about is the About page in MDX, whose <Milestone when=\"Sep 2017\">…</Milestone> tags are its timeline; facts are replaced whole; timeline is an older list, shown only when the text has no milestones); social_links replaces the whole list; chat.open is off, me (only the admin) or everyone; chat.github_accounts and chat.github_leave_out (owner/name) replace their whole lists",
  effect: "write",
  permission: "settings:write",
  input: z
    .object({
      profile: patchOf(profileSettingsSchema).optional(),
      // No default here: leaving the links out must keep them, not save an
      // empty list (socialLinksSchema defaults to []).
      social_links: z.array(socialLinkSchema).optional(),
      seo: patchOf(seoSettingsSchema).optional(),
      chat: patchOf(chatSettingsSchema).optional(),
    })
    .refine((v) => v.profile || v.social_links || v.seo || v.chat, "Give profile, social_links, seo or chat"),
  run: async ({ supabase }, input) => {
    const raw = await adminGetSettings(supabase);
    const rows: { key: string; value: Json }[] = [];
    const check = <S extends z.ZodType>(schema: S, value: unknown) => {
      const parsed = schema.safeParse(value);
      if (!parsed.success) throw new OpError(firstIssue(parsed.error));
      return parsed.data;
    };
    if (input.profile) {
      const current = (raw.profile ?? {}) as Record<string, unknown>;
      rows.push({ key: "profile", value: check(profileSettingsSchema, { ...current, ...input.profile }) as Json });
    }
    if (input.seo) {
      const current = (raw.seo ?? {}) as Record<string, unknown>;
      rows.push({ key: "seo", value: check(seoSettingsSchema, { ...current, ...input.seo }) as Json });
    }
    if (input.chat) {
      const current = (raw.chat ?? {}) as Record<string, unknown>;
      rows.push({ key: "chat", value: check(chatSettingsSchema, { ...current, ...input.chat }) as Json });
    }
    if (input.social_links) {
      rows.push({ key: "social_links", value: check(socialLinksSchema, input.social_links) as Json });
    }
    const { error } = await supabase.from("site_settings").upsert(rows);
    if (error) throw dbError(error);
    return { data: { saved: rows.map((r) => r.key) }, revalidate: { tags: [CACHE_TAGS.settings] } };
  },
});

export const checkGithub = defineOp({
  name: "check_github",
  about:
    "Copy what the visitor chat reads of GitHub now instead of within the hour: the README and the list of files of every public repository of the accounts in chat.github_accounts. Says which repositories it has",
  effect: "write",
  permission: "settings:write",
  input: z.object({}),
  run: async () => {
    const result = await syncGitHub({ every: 20_000 });
    if (!result) throw new OpError("GitHub is being checked already. Give it a moment");
    const n = result.repos.length;
    return {
      data: result,
      message: `${n} public ${n === 1 ? "repository" : "repositories"}, ${result.copied} copied just now${result.removed > 0 ? `, ${result.removed} gone` : ""}.${result.problem ? ` ${result.problem}` : ""}`,
      revalidate: { tags: [CACHE_TAGS.github] },
    };
  },
});
