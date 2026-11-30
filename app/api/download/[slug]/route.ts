import { headers } from "next/headers";
import { NextResponse, after } from "next/server";

import { sendAlert } from "@/lib/alerts";

import { currentUser } from "@/lib/actions/guard";
import { downloadContext } from "@/lib/download-context";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Secure research-PDF downloads.
 *
 * Papers are free for everyone (no login), but the bucket is private: the
 * stored path grants nothing on its own. This route looks up the published
 * paper, logs the download (attributed to the reader when signed in), then
 * 302-redirects to a 60-second signed URL. All with the service role: the
 * browser's roles can't reach the database (migration 20261201000000).
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;

  const admin = createAdminClient();
  const { data: paper } = await admin
    .from("research_papers")
    .select("slug, pdf_path")
    .eq("slug", slug)
    .eq("status", "published")
    .lte("published_at", new Date().toISOString())
    .maybeSingle();

  if (!paper) {
    return NextResponse.json({ error: "Paper not found" }, { status: 404 });
  }

  // Bots are served too (Google Scholar should keep indexing) but tagged,
  // so they don't count and don't email.
  const { referrer, country, flag } = downloadContext(await headers());
  const user = await currentUser();
  await admin.rpc("log_paper_download", {
    paper_slug: paper.slug,
    p_referrer: referrer,
    p_country: country,
    p_flag: flag,
    p_user_id: user?.id,
  });
  if (!flag)
    after(() =>
      sendAlert(
        `Paper downloaded: ${paper.slug}`,
        `Someone downloaded ${paper.slug}.pdf${country ? ` from ${country}` : ""}${referrer ? ` via ${referrer}` : ""}.`,
      ),
    );

  const { data: signed, error } = await admin.storage
    .from("research")
    .createSignedUrl(paper.pdf_path, 60, { download: `${paper.slug}.pdf` });

  if (error || !signed) {
    return NextResponse.json(
      { error: "File temporarily unavailable" },
      { status: 503 },
    );
  }

  return NextResponse.redirect(signed.signedUrl, 302);
}
