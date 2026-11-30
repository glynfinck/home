import { NextResponse } from "next/server";

import { currentIsAdmin, currentUser } from "@/lib/actions/guard";
import { listPostComments } from "@/lib/comments";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * A post's comment thread as the caller may see it (lib/comments.ts). The
 * article itself prerenders; its comments come from here, with the reader's
 * session, once it has opened.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ postId: string }> }) {
  const { postId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(postId)) {
    return NextResponse.json({ error: "No such post" }, { status: 404 });
  }
  const user = await currentUser();
  const viewer = user ? { id: user.id, isAdmin: await currentIsAdmin() } : null;
  try {
    const comments = await listPostComments(createAdminClient(), postId, viewer);
    return NextResponse.json(comments, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    console.error("[comments]", error);
    return NextResponse.json({ error: "Comments are unavailable" }, { status: 503 });
  }
}
