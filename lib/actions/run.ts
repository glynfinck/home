import "server-only";

import { revalidatePath, updateTag } from "next/cache";

import { requirePermission } from "@/lib/actions/guard";
import type { Operation, Revalidate } from "@/lib/ops/define";
import { runOperation } from "@/lib/ops/run";

import type { ActionResult } from "@/lib/actions/result";

export type { ActionResult };

/** A server action's own way to expire what a write left stale: read-your-own-writes. */
export function expireInAction(revalidate?: Revalidate) {
  for (const tag of revalidate?.tags ?? []) updateTag(tag);
  for (const { path, type } of revalidate?.paths ?? []) revalidatePath(path, type);
}

/**
 * Runs an operation for an admin page's server action, as the signed-in
 * admin (lib/actions/guard.ts), and answers the form's result shape. A fault
 * shows `fallback`; its cause goes to the log.
 */
export async function runAction(op: Operation, input: unknown, fallback: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await requirePermission(op.permission);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Not authorized" };
  }
  const outcome = await runOperation(op, ctx, input);
  if (!outcome.ok) {
    if (outcome.fault) console.error(`[${op.name}]`, outcome.fault);
    return { ok: false, error: outcome.fault ? fallback : outcome.error };
  }
  expireInAction(outcome.revalidate);
  const data = outcome.data as { id?: unknown } | null;
  return {
    ok: true,
    ...(typeof data?.id === "string" ? { id: data.id } : {}),
    ...(outcome.message ? { message: outcome.message } : {}),
  };
}

export type DataResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** runAction for a page that needs the operation's data back (a listing, an upload URL). */
export async function runForData<T>(op: Operation, input: unknown, fallback: string): Promise<DataResult<T>> {
  let ctx;
  try {
    ctx = await requirePermission(op.permission);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Not authorized" };
  }
  const outcome = await runOperation(op, ctx, input);
  if (!outcome.ok) {
    if (outcome.fault) console.error(`[${op.name}]`, outcome.fault);
    return { ok: false, error: outcome.fault ? fallback : outcome.error };
  }
  expireInAction(outcome.revalidate);
  return { ok: true, data: outcome.data as T };
}
