import { revalidateTag } from "next/cache";

import { CACHE_TAGS } from "@/lib/data/settings";
import { checkLinks } from "@/lib/link-check";

export const maxDuration = 120;

/**
 * Vercel calls this once a day (`schedules` in vercel.json). There is no secret
 * to keep: it takes nothing from the caller, says nothing that isn't public,
 * and does its work once a day however often it is called.
 */
export async function GET() {
  try {
    const result = await checkLinks();
    if (!result) return Response.json({ skipped: "checked today already" });
    if (result.changed) revalidateTag(CACHE_TAGS.experience, { expire: 0 });
    return Response.json({ checked: result.checked, broken: result.broken });
  } catch (error) {
    console.error("link check", error instanceof Error ? error.message : error);
    return Response.json({ error: "The links weren't checked" }, { status: 500 });
  }
}
