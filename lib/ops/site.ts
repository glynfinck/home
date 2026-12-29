import "server-only";

import { z } from "zod";

import { adminGetAnalytics, adminGetStats, adminNavCounts } from "@/lib/data/admin";
import { ALL_CACHE_TAGS } from "@/lib/data/settings";
import { adminGetVisits, adminListShareLinks, adminOnSiteNow } from "@/lib/data/visits";
import { dbError, defineOp, idSchema } from "@/lib/ops/define";

export const siteOverview = defineOp({
  name: "site_overview",
  about:
    "The admin overview: how many posts, projects, papers, experience records, datasets, charts, tag logos and share links there are, total views and downloads, comments (and hidden ones, and this week's), and visitors on the site in the last 5 minutes",
  effect: "read",
  permission: "admin:read",
  input: z.object({}),
  run: async ({ supabase }) => {
    const [stats, counts, onSiteNow] = await Promise.all([
      adminGetStats(supabase),
      adminNavCounts(supabase),
      adminOnSiteNow(supabase),
    ]);
    return { data: { ...stats, counts, onSiteNow } };
  },
});

export const siteAnalytics = defineOp({
  name: "site_analytics",
  about:
    "Visits and downloads over the last N days (default 30): visitors and views per day, top pages, referrers and countries, paper and resume downloads per day and the latest download events. Bots and Glyn's own visits are already left out",
  effect: "read",
  permission: "admin:read",
  input: z.object({ days: z.number().int().min(1).max(365).default(30) }),
  run: async ({ supabase }, { days }) => {
    const [visits, downloads] = await Promise.all([
      adminGetVisits(days, supabase),
      adminGetAnalytics(days, supabase),
    ]);
    return { data: { days, visits, downloads } };
  },
});

/**
 * Expires every cached read and every rendered page at once: for edits made
 * outside the admin (Supabase Studio, a script) or anything that looks stale.
 */
export const refreshSite = defineOp({
  name: "refresh_site",
  about:
    "Make the live site show the latest of everything now: expires every cached read and rendered page. Saves through these tools already do this for what they change",
  effect: "write",
  permission: "settings:write",
  input: z.object({}),
  run: async () => ({
    data: { refreshed: true },
    revalidate: { tags: [...ALL_CACHE_TAGS], paths: [{ path: "/", type: "layout" }] },
  }),
});

/* ----------------------------- share links ------------------------------ */

const LINK_PATHS = [{ path: "/admin/links" }];

export const listShareLinks = defineOp({
  name: "list_share_links",
  about: "List the share links (glyn.dev/r/<code>): label, code, the page it opens, and how often it has been opened",
  effect: "read",
  permission: "admin:read",
  input: z.object({}),
  run: async ({ supabase }) => ({ data: { links: await adminListShareLinks(supabase) } }),
});

export const linkSchema = z.object({
  label: z.string().trim().min(1, "Give the link a label").describe("Who or where it's for, e.g. 'Jane at Acme'"),
  code: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,39}$/, "Code: 2 to 40 lowercase letters, digits or dashes")
    .describe("The part after /r/"),
  target_path: z
    .string()
    .trim()
    .regex(/^\/(?!\/)/, "Target must be a path on this site, like /research/…")
    .describe("A path on the site, like /research/some-paper"),
});

export const createShareLink = defineOp({
  name: "create_share_link",
  about:
    "Make a share link, glyn.dev/r/<code>, that opens a page on the site and records who it was for (visits arrive with ?ref=<code>)",
  effect: "write",
  permission: "share_links:write",
  additive: true,
  input: linkSchema,
  run: async ({ supabase }, input) => {
    const { data, error } = await supabase.from("share_links").insert(input).select("id, code").single();
    if (error) throw dbError(error, { "23505": "That code is taken" });
    return { data, revalidate: { paths: LINK_PATHS } };
  },
});

export const deleteShareLink = defineOp({
  name: "delete_share_link",
  about: "Delete a share link for good; glyn.dev/r/<code> stops working",
  effect: "write",
  permission: "share_links:write",
  destructive: true,
  input: z.object({ id: idSchema }),
  run: async ({ supabase }, { id }) => {
    const { error } = await supabase.from("share_links").delete().eq("id", id);
    if (error) throw dbError(error);
    return { data: { id }, revalidate: { paths: LINK_PATHS } };
  },
});
