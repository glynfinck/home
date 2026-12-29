import "server-only";

import type { User } from "@supabase/supabase-js";
import { z } from "zod";

import type { Permission, Role } from "@/lib/permissions";
import type { DbClient } from "@/lib/supabase/server";

// The operation registry (lib/ops/index.ts): every admin move on the site,
// named once, with its input, what it does in plain words and whether it
// reads, changes or removes something. The admin pages' server actions
// (lib/actions/*) and the admin MCP (lib/mcp/server.ts) both run these, so
// the two can't drift apart. Modelled on Jonz's operation registry.

/** Who is acting, as which role (lib/permissions.ts), and the service-role client the operation runs with. */
export type OpContext = { supabase: DbClient; user: User; role: Role };

/** Cache tags and paths a write leaves stale. The caller expires them its own way. */
export type Revalidate = {
  tags?: string[];
  paths?: { path: string; type?: "page" | "layout" }[];
};

export type OpResult<O> = {
  data: O;
  /** One line for a toast, when there is more to say than "saved". */
  message?: string;
  revalidate?: Revalidate;
};

/**
 * A refusal meant for the person: its message is shown as it is (a slug
 * already in use, a chart still drawing a dataset). Anything else thrown is
 * a fault, and only a generic line is shown.
 */
export class OpError extends Error {}

export interface Operation<I extends z.ZodType = z.ZodType, O = unknown> {
  /** snake_case, the MCP tool's name. */
  name: string;
  /** One plain sentence on what it does: the tool's description. */
  about: string;
  effect: "read" | "write";
  /** What a role needs to run it, checked by `runOperation` before anything else. */
  permission: Permission;
  /**
   * It removes something that can't be brought back (a row, a file). Claude
   * asks before it runs one. Saves are not destructive: they can be saved back.
   */
  destructive?: true;
  /** A write that only adds something new and changes nothing already there. */
  additive?: true;
  input: I;
  run: (ctx: OpContext, input: z.output<I>) => Promise<OpResult<O>>;
}

export function defineOp<I extends z.ZodType, O>(op: Operation<I, O>): Operation<I, O> {
  return op;
}

/** Postgres error → a refusal with words people can read. */
export function dbError(
  error: { code?: string; message: string },
  words: Partial<Record<string, string>> = {},
): OpError {
  return new OpError((error.code && words[error.code]) || error.message);
}

export const slugSchema = z
  .string()
  .trim()
  .min(1, "Slug is required")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, digits, dashes");

export const statusSchema = z.enum(["draft", "published", "archived"]);

export const idSchema = z.string().uuid();

/** Find one thing by its id or its slug. */
export const byIdOrSlug = z
  .object({
    id: idSchema.optional().describe("The row's id"),
    slug: z.string().trim().optional().describe("Or its slug"),
  })
  .refine((v) => v.id || v.slug, "Give an id or a slug");

/**
 * The input of a save_* operation: every field optional, plus an optional
 * id. With an id it changes that row and only the fields given; without one
 * it makes a new row, and the full schema decides what is required.
 */
export function saveInput<S extends z.ZodObject>(full: S) {
  return full.partial().extend({
    id: idSchema.optional().describe("The row to change. Leave out to create one."),
  });
}

/** The first problem with an input, in the schema's own words. */
export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  const where = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
  return issue.message.startsWith("Invalid") ? `${where}${issue.message}` : issue.message;
}

/** Parses with `schema`, refusing with the first issue's words. */
export function parseOr<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new OpError(firstIssue(parsed.error));
  return parsed.data;
}

/** Only the keys actually given: a partial input leaves the rest as they are. */
export function defined<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}
