import "server-only";

import { OpError, firstIssue, type OpContext, type Operation, type OpResult } from "@/lib/ops/define";

export type Outcome<O = unknown> =
  | ({ ok: true } & OpResult<O>)
  | { ok: false; error: string; fault?: unknown };

/**
 * Checks the input and runs the operation as `ctx`. A refusal (bad input, an
 * OpError) comes back with its words; anything else is a fault, with a
 * generic line, and the cause kept for the caller's log.
 */
export async function runOperation<O>(
  op: Operation<never, O> | Operation,
  ctx: OpContext,
  input: unknown,
): Promise<Outcome<O>> {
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
