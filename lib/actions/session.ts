"use server";

import { currentIsAdmin } from "@/lib/actions/guard";

/** Whether the signed-in reader is the admin, for the navbar's Admin link. */
export async function sessionIsAdmin(): Promise<boolean> {
  try {
    return await currentIsAdmin();
  } catch {
    return false;
  }
}
