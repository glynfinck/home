import { describe, expect, it } from "vitest";

import { allowedClientIds, clientAllowed } from "@/lib/mcp/clients";

describe("MCP client allow-list", () => {
  it("lets any app ask when no list is set", () => {
    expect(allowedClientIds("")).toBeNull();
    expect(allowedClientIds(undefined)).toBeNull();
    expect(clientAllowed("anything", null)).toBe(true);
  });

  it("reads a comma-separated list", () => {
    expect(allowedClientIds(" a , b ,, ")).toEqual(["a", "b"]);
  });

  it("admits only listed apps once a list is set", () => {
    const list = ["claude-id"];
    expect(clientAllowed("claude-id", list)).toBe(true);
    expect(clientAllowed("phisher-id", list)).toBe(false);
    expect(clientAllowed(null, list)).toBe(false);
  });
});
