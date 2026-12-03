import { describe, expect, it } from "vitest";
import { z } from "zod";

import { OPERATIONS } from "@/lib/ops";
import { toolAnnotations } from "@/lib/mcp/server";

// The operation registry (lib/ops): what the admin pages and /mcp both run.

describe("operation registry", () => {
  it("names each operation once, in snake_case", () => {
    const names = OPERATIONS.map((op) => op.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z]+(_[a-z]+)*$/);
  });

  it("turns every input into a JSON Schema object, as MCP tool definitions need", () => {
    for (const op of OPERATIONS) {
      const schema = z.toJSONSchema(op.input, { io: "input" }) as { type?: string };
      expect(schema.type, op.name).toBe("object");
    }
  });

  it("says what each one does in a sentence, without a trailing full stop", () => {
    for (const op of OPERATIONS) {
      expect(op.about.length, op.name).toBeGreaterThan(20);
      expect(op.about.endsWith("."), op.name).toBe(false);
    }
  });

  it("marks every delete destructive, and only writes", () => {
    for (const op of OPERATIONS) {
      if (/^delete_|^merge_/.test(op.name)) expect(op.destructive, op.name).toBe(true);
      if (op.destructive) expect(op.effect, op.name).toBe("write");
      if (op.effect === "read") expect(op.name, op.name).toMatch(/^(list|get|read|site)_/);
    }
  });

  it("gives MCP clients every hint outright", () => {
    for (const op of OPERATIONS) {
      const hints = toolAnnotations(op);
      expect(hints.readOnlyHint).toBe(op.effect === "read");
      expect(hints.destructiveHint).toBe(op.destructive === true);
    }
  });
});

describe("save_settings", () => {
  // A profile-only save once wrote an empty social_links list, because the
  // links schema defaults to []. Leaving a part out must keep it.
  it("leaves out the parts that were not given", () => {
    const op = OPERATIONS.find((o) => o.name === "save_settings")!;
    const parsed = op.input.parse({ profile: { headline: "x" } }) as Record<string, unknown>;
    expect(parsed.social_links).toBeUndefined();
    expect(parsed.seo).toBeUndefined();
  });
});
