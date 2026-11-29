import { NextResponse, after } from "next/server";

import { sendAlert } from "@/lib/alerts";
import { createAdminClient } from "@/lib/supabase/admin";
import { REF_CODE, SELF_COOKIE, isBot } from "@/lib/visits";

/**
 * Tagged share link: /r/<code> counts the click and redirects to the page
 * with ?ref=<code>, so the visit that follows is credited to this link.
 * An unknown code goes to the home page rather than a 404.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const code = (await params).code.toLowerCase();
  const home = new URL("/", request.url);
  if (!REF_CODE.test(code)) return NextResponse.redirect(home, 302);

  const userAgent = request.headers.get("user-agent");
  const counted =
    !isBot(userAgent) && !request.headers.get("cookie")?.includes(`${SELF_COOKIE}=1`);
  const admin = createAdminClient();

  let target: string | null = null;
  if (counted) {
    const { data } = await admin.rpc("open_share_link", { p_code: code });
    target = data ?? null;
  } else {
    const { data } = await admin
      .from("share_links")
      .select("target_path")
      .eq("code", code)
      .maybeSingle();
    target = data?.target_path ?? null;
  }
  if (!target) return NextResponse.redirect(home, 302);

  const url = new URL(target, request.url);
  url.searchParams.set("ref", code);

  if (counted) {
    const country = request.headers.get("x-vercel-ip-country");
    after(() =>
      sendAlert(
        `Share link opened: ${code}`,
        `Someone opened /r/${code} (${target})${country ? ` from ${country}` : ""}.`,
      ),
    );
  }
  return NextResponse.redirect(url, 302);
}
