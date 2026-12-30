import { NextResponse, after } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  REF_CODE,
  countablePath,
  externalReferrer,
  isBot,
  isOwnBrowser,
  visitorOf,
} from "@/lib/visits";

/**
 * Page-view beacon. The site sends { path, referrer, ref } with
 * navigator.sendBeacon on each page; this drops bots and the owner's own
 * browser, then records one cookieless row. Always answers 204 so a beacon
 * never shows an error in anyone's console.
 */
export async function POST(request: Request) {
  const done = new NextResponse(null, { status: 204 });
  if (isBot(request.headers.get("user-agent"))) return done;
  if (isOwnBrowser(request.headers)) return done;
  const who = visitorOf(request.headers);
  if (!who) return done;

  let body: { path?: unknown; referrer?: unknown; ref?: unknown };
  try {
    body = JSON.parse(await request.text());
  } catch {
    return done;
  }
  if (!countablePath(body.path)) return done;

  const siteHost = request.headers.get("host");
  const row = {
    path: body.path.split("?")[0].split("#")[0],
    ...who,
    referrer: externalReferrer(body.referrer, siteHost),
    ref_code: typeof body.ref === "string" && REF_CODE.test(body.ref) ? body.ref : null,
  };

  after(async () => {
    const { error } = await createAdminClient().from("page_views").insert(row);
    if (error) console.error("page view not recorded", error.message);
  });
  return done;
}
