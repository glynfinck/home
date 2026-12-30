import { revalidateTag } from "next/cache";

import { CACHE_TAGS } from "@/lib/data/settings";
import { syncGitHub } from "@/lib/github-sync";

export const maxDuration = 120;

/**
 * Vercel calls this once an hour (`schedules` in vercel.json). As with the
 * link check there is no secret to keep: it takes nothing from the caller,
 * says nothing about what it found, and does its work once an hour however
 * often it is called.
 */
export async function GET() {
  try {
    const result = await syncGitHub();
    if (!result) return Response.json({ skipped: "checked within the hour" });
    if (result.copied + result.removed > 0) revalidateTag(CACHE_TAGS.github, { expire: 0 });
    return Response.json({ copied: result.copied, removed: result.removed });
  } catch (error) {
    console.error("github check", error instanceof Error ? error.message : error);
    return Response.json({ error: "GitHub wasn't checked" }, { status: 500 });
  }
}
