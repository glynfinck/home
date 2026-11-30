import { NextResponse, after } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import { isBot } from "@/lib/visits";

/**
 * One read of a published post, from the article's view tracker. Counts only
 * published posts (increment_post_views checks), skips bots, and always
 * answers 204 so a tracker never shows an error in anyone's console.
 */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const done = new NextResponse(null, { status: 204 });
  if (!/^[a-z0-9-]{1,200}$/.test(slug) || isBot(request.headers.get("user-agent"))) return done;
  after(async () => {
    const { error } = await createAdminClient().rpc("increment_post_views", { post_slug: slug });
    if (error) console.error("post view not counted", error.message);
  });
  return done;
}
