"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ActionResult } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/actions/guard";

type Result = ActionResult;

const linkSchema = z.object({
  label: z.string().trim().min(1, "Give the link a label"),
  code: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,39}$/, "Code: 2 to 40 lowercase letters, digits or dashes"),
  target_path: z
    .string()
    .trim()
    .regex(/^\/(?!\/)/, "Target must be a path on this site, like /research/…"),
});

export async function createShareLink(input: z.input<typeof linkSchema>): Promise<Result> {
  try {
    const { supabase } = await requireAdmin();
    const parsed = linkSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
    const { data, error } = await supabase
      .from("share_links")
      .insert(parsed.data)
      .select("id")
      .single();
    if (error) {
      return {
        ok: false,
        error: error.code === "23505" ? "That code is taken" : error.message,
      };
    }
    revalidatePath("/admin/links");
    return { ok: true, id: data.id };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Failed" };
  }
}

export async function deleteShareLink(id: string): Promise<Result> {
  try {
    const { supabase } = await requireAdmin();
    const { error } = await supabase.from("share_links").delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/links");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Failed" };
  }
}
