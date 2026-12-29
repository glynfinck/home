import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { can, type Permission, type Role } from "@/lib/permissions";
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

/** Which role the person asking holds (lib/permissions.ts). */
export const currentRole = cache(async (): Promise<Role> => {
  const user = await currentUser();
  if (!user) return "visitor";
  const { data: profile, error } = await createAdminClient()
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;
  return profile?.is_admin ? "admin" : "reader";
});

/** Whether the person asking may do it. */
export const allowed = async (permission: Permission) => can(await currentRole(), permission);

/**
 * The person asking, once the matrix says they may do it. This is the
 * enforcement for server actions and routes: past it, the work runs with the
 * service role, as the admin MCP's does (lib/ops/context.ts).
 */
export async function requirePermission(permission: Permission) {
  const [user, role] = [await currentUser(), await currentRole()];
  if (!user) throw new Error("Not authenticated");
  if (!can(role, permission)) throw new Error("Not authorized");
  return { supabase: createAdminClient(), user, role };
}

/**
 * The service-role client for an admin page's readers (lib/data/admin.ts),
 * after the same check. A page segment can render alongside the admin
 * layout's own redirect, so a caller who may not see the admin is sent home
 * here too rather than shown an error.
 */
export async function adminDb() {
  if (!(await allowed("admin:read"))) redirect("/");
  return createAdminClient();
}
