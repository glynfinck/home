import "server-only";

import { can } from "@/lib/permissions";
import { OpError, firstIssue, type OpContext, type Operation, type OpResult } from "@/lib/ops/define";

export type Outcome<O = unknown> =
  | ({ ok: true } & OpResult<O>)
  | { ok: false; error: string; fault?: unknown };

/**
 * Checks that `ctx` may do this at all (lib/permissions.ts) and the input, then runs the operation. A refusal (not allowed, bad input, an
 * OpError) comes back with its words; anything else is a fault, with a
 * generic line, and the cause kept for the caller's log.
 */
export async function runOperation<O>(
  op: Operation<never, O> | Operation,
  ctx: OpContext,
  input: unknown,
): Promise<Outcome<O>> {
  if (!can(ctx.role, op.permission)) return { ok: false, error: "Not authorized" };
  const parsed = op.input.safeParse(input ?? {});
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  try {
    const result = (await (op as Operation).run(ctx, parsed.data as never)) as OpResult<O>;
    return { ok: true, ...result };
  } catch (error) {
    if (error instanceof OpError) return { ok: false, error: error.message };
    return { ok: false, error: "Something went wrong on the site's side", fault: error };
  }
}
