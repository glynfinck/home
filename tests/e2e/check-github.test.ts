import { afterAll, describe, expect, it } from "vitest";

import { adminClient } from "../helpers/supabase";

// The hourly check of GitHub over HTTP. Its address is public, so what matters
// here is that a second call does nothing. What it copies is in
// tests/integration/github-sync.test.ts.

const db = adminClient();
const started = (at: Date) => db.from("github_sync").update({ started_at: at.toISOString() }).eq("id", true);

afterAll(async () => void (await started(new Date(0))));

describe("the GitHub check's address", () => {
  it("does nothing within the hour, and says nothing about the repositories", async () => {
    // This hour is taken already, so nothing here goes out to the internet.
    const { error } = await started(new Date());
    expect(error).toBeNull();
    const response = await fetch("http://localhost:3000/api/check-github");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ skipped: "checked within the hour" });
  });
});
