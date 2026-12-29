import { afterEach, describe, expect, it, vi } from "vitest";

import { nextChecks, opens, statusOf } from "@/lib/link-check";

const now = new Date("2026-12-30T09:00:00.000Z");
const yesterday = "2026-12-29T09:00:00.000Z";

describe("what an answer means", () => {
  it.each([200, 204, 304, 400, 401, 403, 429, 999])("%s is a page a person can open", (status) => {
    expect(opens(status)).toBe(true);
  });
  it.each([null, 404, 410, 500, 503])("%s isn't", (status) => {
    expect(opens(status)).toBe(false);
  });
});

describe("what is kept about each link", () => {
  const next = (status: number | null, failing_since: string | null) =>
    nextChecks([{ url: "https://a.example", status }], [{ url: "https://a.example", failing_since }], now)[0].failing_since;

  it("starts counting at the first failure, and keeps that start", () => {
    expect(next(404, null)).toBe(now.toISOString());
    expect(next(404, yesterday)).toBe(yesterday);
  });
  it("forgets it the day the link opens", () => expect(next(200, yesterday)).toBeNull());

  it("keeps nothing when no link answered at all, which is this server's trouble", () => {
    const urls = ["https://a.example", "https://b.example", "https://c.example"];
    expect(nextChecks(urls.map((url) => ({ url, status: null })), [], now)).toEqual([]);
    expect(nextChecks(urls.map((url, i) => ({ url, status: i ? null : 200 })), [], now)).toHaveLength(3);
  });
});

describe("asking an address", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("gives the status, or null when nothing answers", async () => {
    vi.stubGlobal("fetch", async () => new Response("page", { status: 404 }));
    expect(await statusOf("https://a.example")).toBe(404);
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    expect(await statusOf("https://a.example")).toBeNull();
  });
});
