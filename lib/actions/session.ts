"use server";

import { allowed } from "@/lib/actions/guard";

/** Whether the person asking may see the admin, for the navbar's Admin link. */
export async function sessionIsAdmin(): Promise<boolean> {
  try {
    return await allowed("admin:read");
  } catch {
    return false;
  }
}
