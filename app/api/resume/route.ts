import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { getProfileSettings } from "@/lib/data/settings";
import { currentUser } from "@/lib/actions/guard";
import { downloadContext } from "@/lib/download-context";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Tracked resume downloads.
 *
 * The resume PDF itself is public (it lives in the `media` bucket), so this
 * route adds no access control — it exists purely so the click is recorded
 * before the redirect. Linking the bucket URL directly, as the buttons used
 * to, meant the request never reached the app and nothing was ever counted.
 */
export async function GET() {
  const { resume_url: resumeUrl } = await getProfileSettings();

  // No resume uploaded yet: the buttons are hidden in that case, so this is
  // only reachable by hand.
  if (!resumeUrl) {
    return NextResponse.json({ error: "No resume available" }, { status: 404 });
  }

  const { referrer, country, flag } = downloadContext(await headers());
  const user = await currentUser();
  await createAdminClient().rpc("log_resume_download", {
    p_referrer: referrer,
    p_country: country,
    p_flag: flag,
    p_user_id: user?.id,
  });

  return NextResponse.redirect(resumeUrl, 302);
}
