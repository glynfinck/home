import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in person, from the session cookie. Auth only: the database
 * grants the browser's roles nothing (migration 20261201000000_api_only), so
 * anything this person may read or write goes through the app's own checks.
 * Null when signed out, or for a token an OAuth app holds (an MCP client acts
 * only through /mcp).
 */
export const currentUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: claims } = await supabase.auth.getClaims();
  if (claims?.claims && "client_id" in claims.claims && claims.claims.client_id) return null;
  return user;
});

/** Whether the signed-in person is the site's admin. */
export const currentIsAdmin = cache(async (): Promise<boolean> => {
  const user = await currentUser();
  if (!user) return false;
  const { data: profile, error } = await createAdminClient()
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;
  return Boolean(profile?.is_admin);
});

/**
 * Admin assertion for server actions, admin pages and their readers. This is
 * the enforcement: once it passes, the work runs with the service role, as
 * the admin MCP's does (lib/ops/context.ts). Memoised per request.
 */
export const requireAdmin = cache(async () => {
  const user = await currentUser();
  if (!user) throw new Error("Not authenticated");
  if (!(await currentIsAdmin())) throw new Error("Not authorized");
  return { supabase: createAdminClient(), user };
});

/**
 * The service-role client for an admin page's readers (lib/data/admin.ts),
 * after the same check. A page segment can render alongside the admin
 * layout's own redirect, so a caller who isn't the admin is sent home here
 * too rather than shown an error.
 */
export async function adminDb() {
  if (!(await currentIsAdmin())) redirect("/");
  return createAdminClient();
}
