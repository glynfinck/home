import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { buildMcpServer } from "@/lib/mcp/server";
import { OPERATIONS } from "@/lib/ops";
import type { OpContext } from "@/lib/ops/define";
import { runOperation } from "@/lib/ops/run";
import {
  PERMISSIONS,
  PERMISSION_NAMES,
  ROLE_NAMES,
  can,
  matrixTable,
  type Permission,
  type Role,
} from "@/lib/permissions";

// The permission matrix (lib/permissions.ts): what must stay true of it
// whatever is added, and that every operation really is held to it. Pages and
// routes are asked over real HTTP in tests/e2e/rbac.test.ts.

const heldBy = (role: Role) => PERMISSION_NAMES.filter((p) => can(role, p));

describe("the matrix", () => {
  it("gives nothing to someone it can't place", () => {
    for (const p of PERMISSION_NAMES) {
      expect(can(null, p), p).toBe(false);
      expect(can(undefined, p), p).toBe(false);
    }
  });

  it("only lets the chat read, and only what a visitor could read anyway", () => {
    expect(heldBy("chat")).toEqual(["site:read"]);
    for (const p of heldBy("chat")) {
      expect(p.endsWith(":read"), p).toBe(true);
      expect(can("visitor", p), p).toBe(true);
    }
  });

  it("never gives someone less for signing in", () => {
    for (const p of heldBy("visitor")) expect(can("reader", p), p).toBe(true);
    for (const p of heldBy("reader")) expect(can("admin", p), p).toBe(true);
  });

  it("gives the admin everything", () => {
    expect(heldBy("admin")).toEqual(PERMISSION_NAMES);
  });

  it("keeps everything of the admin's from visitors, readers and the chat", () => {
    const theirs: Permission[] = ["site:read", "comments:read", "comments:write_own"];
    for (const role of ["visitor", "reader", "chat"] as const) {
      for (const p of heldBy(role)) expect(theirs, `${role} ${p}`).toContain(p);
    }
  });

  it("never lets a connected app approve its own deletes", () => {
    expect(can("connector", "approvals:write")).toBe(false);
  });

  it("is the table README.md shows", () => {
    expect(readFileSync("README.md", "utf8")).toContain(matrixTable());
  });
});

describe("every operation, as every role", () => {
  /** A context that notes the first touch of the database instead of reaching one. */
  function context(role: Role) {
    let touched = false;
    const supabase = new Proxy({}, {
      get() {
        touched = true;
        throw new Error("touched the database");
      },
    });
    return {
      ctx: { supabase, user: { id: "00000000-0000-4000-8000-000000000000" }, role } as unknown as OpContext,
      touched: () => touched,
    };
  }

  it("needs a level that fits what it does", () => {
    for (const op of OPERATIONS) {
      expect(op.permission, op.name).toMatch(op.effect === "read" ? /:read$/ : /:write$/);
    }
  });

  // Every one here can show drafts, so none may be the public's.
  it("is out of reach of visitors, readers and the chat, before it touches anything", async () => {
    for (const role of ["visitor", "reader", "chat"] as const) {
      for (const op of OPERATIONS) {
        const { ctx, touched } = context(role);
        const outcome = await runOperation(op, ctx, {});
        expect(outcome, `${role} ${op.name}`).toEqual({ ok: false, error: "Not authorized" });
        expect(touched(), `${role} ${op.name}`).toBe(false);
      }
    }
  });

  it("answers each cell of the matrix", async () => {
    // Input no operation accepts, so nothing runs: past the permission check
    // the refusal is about the input instead.
    for (const role of ROLE_NAMES) {
      for (const op of OPERATIONS) {
        const { ctx } = context(role);
        const outcome = await runOperation(op, ctx, "not an object");
        expect(outcome.ok, `${role} ${op.name}`).toBe(false);
        const refused = !outcome.ok && outcome.error === "Not authorized";
        expect(refused, `${role} ${op.name}`).toBe(!PERMISSIONS[op.permission][role]);
      }
    }
  });

  it("offers a connected app every tool, and the chat none of them", () => {
    const tools = (role: Role) =>
      Object.keys(
        (buildMcpServer(context(role).ctx) as unknown as { _registeredTools: Record<string, unknown> })
          ._registeredTools,
      );
    expect(tools("connector")).toEqual(OPERATIONS.map((op) => op.name));
    expect(tools("chat")).toEqual([]);
  });
});

describe("the code", () => {
  const files = ["app", "lib", "components"].flatMap((dir) =>
    readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f))
      .map((f) => path.join(dir, f)),
  );
  const source = new Map(files.map((f) => [f, readFileSync(f, "utf8")]));

  it("reads is_admin in the two places that work out a role, and nowhere else", () => {
    const uses = [...source].filter(([, text]) => /["'.]is_admin\b/.test(text)).map(([f]) => f);
    expect(uses.sort()).toEqual(["lib/actions/guard.ts", "lib/ops/context.ts"]);
  });

  it("checks every permission somewhere, so none is only for show", () => {
    const checked = new Set<string>(OPERATIONS.map((op) => op.permission));
    for (const [file, text] of source) {
      if (file === "lib/permissions.ts") continue;
      for (const [, p] of text.matchAll(/(?:allowed|requirePermission|can)\([^)]*"([a-z_]+:[a-z_]+)"/g)) checked.add(p);
    }
    // site:read is what the static pages show everyone. The chat's own reads
    // will ask for it by name.
    expect(PERMISSION_NAMES.filter((p) => !checked.has(p))).toEqual(["site:read"]);
  });
});
