import { NextResponse, after } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  REF_CODE,
  SELF_COOKIE,
  clientIp,
  countablePath,
  deviceOf,
  externalReferrer,
  isBot,
  visitorId,
} from "@/lib/visits";

/**
 * Page-view beacon. The site sends { path, referrer, ref } with
 * navigator.sendBeacon on each page; this drops bots and the owner's own
 * browser, then records one cookieless row. Always answers 204 so a beacon
 * never shows an error in anyone's console.
 */
export async function POST(request: Request) {
  const done = new NextResponse(null, { status: 204 });
  const userAgent = request.headers.get("user-agent");
  if (isBot(userAgent)) return done;
  if (request.headers.get("cookie")?.includes(`${SELF_COOKIE}=1`)) return done;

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
    visitor: visitorId(clientIp(request.headers), userAgent!),
    referrer: externalReferrer(body.referrer, siteHost),
    ref_code: typeof body.ref === "string" && REF_CODE.test(body.ref) ? body.ref : null,
    country: request.headers.get("x-vercel-ip-country"),
    device: deviceOf(userAgent!),
  };

  after(async () => {
    const { error } = await createAdminClient().from("page_views").insert(row);
    if (error) console.error("page view not recorded", error.message);
  });
  return done;
}
