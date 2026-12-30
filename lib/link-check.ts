import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The daily test of the links that back the experience records up. One that
 * hasn't opened since the day before stops counting as proof (`proofOf`), and
 * counts again the day it opens.
 */

/**
 * Whether an answer means a visitor could open it. A site that turns a script
 * away (401, 403, 429, LinkedIn's 999) is still there for a person.
 */
export const opens = (status: number | null): boolean =>
  status !== null && status !== 404 && status !== 410 && !(status >= 500 && status < 600);

/** What the address answers, after any redirects, or null when nothing does in time. */
export async function statusOf(url: string): Promise<number | null> {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; glyn.dev link check)", Accept: "text/html,*/*" },
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    // Only the answer matters, not the page.
    await response.body?.cancel().catch(() => {});
    return response.status;
  } catch {
    return null;
  }
}

export type LinkCheck = {
  url: string;
  status: number | null;
  checked_at: string;
  failing_since: string | null;
};

/** What to keep about each link, from what it answered today and what was kept before. */
export function nextChecks(
  answers: { url: string; status: number | null }[],
  before: Pick<LinkCheck, "url" | "failing_since">[],
  now = new Date(),
): LinkCheck[] {
  // Everything failing at once is this server's own trouble, not theirs.
  if (answers.length > 2 && answers.every((a) => a.status === null)) return [];
  const since = new Map(before.map((b) => [b.url, b.failing_since]));
  const today = now.toISOString();
  return answers.map(({ url, status }) => ({
    url,
    status,
    checked_at: today,
    failing_since: opens(status) ? null : (since.get(url) ?? today),
  }));
}

/** Every outside address a published record or project gives as proof, once each. */
export async function proofLinks(): Promise<string[]> {
  const db = createAdminClient();
  const [projects, evidence] = await Promise.all([
    db.from("projects").select("live_url, github_url").eq("status", "published"),
    db.from("experience_evidence").select("url, experience!inner(status)").eq("experience.status", "published"),
  ]);
  if (projects.error) throw projects.error;
  if (evidence.error) throw evidence.error;
  const all = [...projects.data.flatMap((p) => [p.live_url, p.github_url]), ...evidence.data.map((e) => e.url)];
  return [...new Set(all.filter((url): url is string => /^https?:\/\//.test(url ?? "")))];
}

/** Postgres: a row with that key is there already. */
const UNIQUE_VIOLATION = "23505";

export type Checked = { checked: number; broken: number; changed: boolean };

/**
 * Checks them all, or does nothing (null) when somebody started that today
 * already. `changed` says whether any link broke or came back.
 */
export async function checkLinks(statusFor = statusOf): Promise<Checked | null> {
  const db = createAdminClient();
  const today = await db.from("link_check_days").insert({});
  if (today.error?.code === UNIQUE_VIOLATION) return null;
  if (today.error) throw today.error;

  const [urls, before] = await Promise.all([
    proofLinks(),
    db.from("link_checks").select("url, failing_since, broken"),
  ]);
  if (before.error) throw before.error;

  // A few at a time: this shares a server with the site.
  const answers: { url: string; status: number | null }[] = [];
  const queue = [...urls];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let url = queue.shift(); url; url = queue.shift()) answers.push({ url, status: await statusFor(url) });
    }),
  );

  const checks = nextChecks(answers, before.data);
  if (checks.length === 0) return { checked: 0, broken: 0, changed: false };
  const saved = await db.from("link_checks").upsert(checks).select("url, broken");
  if (saved.error) throw saved.error;
  // Links nothing points at any more.
  const gone = before.data.filter((b) => !urls.includes(b.url)).map((b) => b.url);
  if (gone.length > 0) {
    const { error } = await db.from("link_checks").delete().in("url", gone);
    if (error) throw error;
  }

  const were = new Set(before.data.filter((b) => b.broken).map((b) => b.url));
  const are = new Set(saved.data.filter((s) => s.broken).map((s) => s.url));
  return {
    checked: checks.length,
    broken: are.size,
    changed: were.size !== are.size || [...are].some((url) => !were.has(url)),
  };
}
