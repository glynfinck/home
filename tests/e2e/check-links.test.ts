import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { adminClient } from "../helpers/supabase";

// The daily link check over HTTP. Its address is public, so what matters here
// is that a second call does nothing. What it decides about a link is in
// tests/unit/link-check.test.ts and tests/integration/link-check.test.ts.

const db = adminClient();
const URL = "http://localhost:3000/api/check-links";
const clear = async () => {
  await db.from("link_checks").delete().neq("url", "");
  await db.from("link_check_days").delete().gte("day", "2000-01-01");
};

beforeAll(clear);
afterAll(clear);

describe("the link check's address", () => {
  it("does nothing once today's check has run, and says nothing about the links", async () => {
    // Today is taken already, so nothing here goes out to the internet.
    const { error } = await db.from("link_check_days").insert({});
    expect(error).toBeNull();
    const response = await fetch(URL);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ skipped: "checked today already" });
    expect((await db.from("link_checks").select("url")).data).toEqual([]);
  });
});
