import { describe, expect, it } from "vitest";

import {
  REF_CODE,
  countablePath,
  deviceOf,
  externalReferrer,
  isBot,
  isOwnBrowser,
  sharePreviewHtml,
  visitorId,
  visitorOf,
} from "@/lib/visits";

const SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

describe("visit tracking", () => {
  it("drops bots, link previewers and empty user agents", () => {
    expect(isBot(null)).toBe(true);
    expect(isBot("LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)")).toBe(true);
    expect(isBot("Googlebot/2.1 (+http://www.google.com/bot.html)")).toBe(true);
    expect(isBot("facebookexternalhit/1.1")).toBe(true);
    expect(isBot("Slackbot-LinkExpanding 1.0")).toBe(true);
    expect(isBot("Mozilla/5.0 HeadlessChrome/120.0")).toBe(true);
    expect(isBot(SAFARI)).toBe(false);
    expect(isBot(CHROME)).toBe(false);
  });

  it("tells phones from laptops", () => {
    expect(deviceOf(SAFARI)).toBe("mobile");
    expect(deviceOf(CHROME)).toBe("desktop");
  });

  it("gives the same person the same id within a day, a new one the next day", () => {
    const day = new Date("2026-11-29T10:00:00Z");
    const later = new Date("2026-11-29T23:00:00Z");
    const next = new Date("2026-11-30T01:00:00Z");
    const id = visitorId("1.2.3.4", CHROME, day);
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    expect(visitorId("1.2.3.4", CHROME, later)).toBe(id);
    expect(visitorId("1.2.3.4", CHROME, next)).not.toBe(id);
    expect(visitorId("1.2.3.5", CHROME, day)).not.toBe(id);
    expect(id).not.toContain("1.2.3.4");
  });

  it("keeps the same few things about a visitor everywhere, and nothing when they ask not to be tracked", () => {
    const headers = { "user-agent": SAFARI, "x-forwarded-for": "1.2.3.4", "x-vercel-ip-country": "GB" };
    expect(visitorOf(new Headers(headers))).toEqual({
      visitor: visitorId("1.2.3.4", SAFARI),
      country: "GB",
      device: "mobile",
    });
    expect(visitorOf(new Headers({ ...headers, dnt: "1" }))).toBeNull();
  });

  it("knows Glyn's own browser by its cookie", () => {
    const own = (cookie: string) => isOwnBrowser(new Headers({ cookie }));
    expect(own("theme=dark; gf_self=1")).toBe(true);
    expect(own("not_gf_self=1")).toBe(false);
    expect(isOwnBrowser(new Headers())).toBe(false);
  });

  it("counts public pages only", () => {
    expect(countablePath("/")).toBe(true);
    expect(countablePath("/blog/hello")).toBe(true);
    expect(countablePath("/admin/posts")).toBe(false);
    expect(countablePath("/api/visit")).toBe(false);
    expect(countablePath("/r/linkedin")).toBe(false);
    expect(countablePath("https://evil.example")).toBe(false);
    expect(countablePath(42)).toBe(false);
  });

  it("keeps only outside referrers, as a host", () => {
    expect(externalReferrer("https://www.linkedin.com/feed/", "glyn.dev")).toBe("linkedin.com");
    expect(externalReferrer("https://glyn.dev/about", "glyn.dev")).toBeNull();
    expect(externalReferrer("not a url", "glyn.dev")).toBeNull();
    expect(externalReferrer("", "glyn.dev")).toBeNull();
  });

  it("accepts share-link codes in the database's format", () => {
    expect(REF_CODE.test("linkedin")).toBe(true);
    expect(REF_CODE.test("acme-recruiter-2026")).toBe(true);
    expect(REF_CODE.test("a")).toBe(false);
    expect(REF_CODE.test("-x")).toBe(false);
    expect(REF_CODE.test("Has Caps")).toBe(false);
  });
});

describe("share link previews", () => {
  const share = "https://glyn.dev/r/linkedin";

  it("points an existing og:url at the share link", () => {
    const html =
      '<html><head><meta property="og:title" content="Glyn"/><meta property="og:url" content="https://glyn.dev"/></head></html>';
    const out = sharePreviewHtml(html, share);
    expect(out).toContain(`<meta property="og:url" content="${share}"/>`);
    expect(out).not.toContain('content="https://glyn.dev"/>');
    expect(out).toContain('og:title');
  });

  it("adds og:url when the page has none", () => {
    const out = sharePreviewHtml('<html><head lang="en"><title>x</title></head></html>', share);
    expect(out).toContain(`<head lang="en"><meta property="og:url" content="${share}"/>`);
  });
});
