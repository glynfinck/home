import { describe, expect, it } from "vitest";

import { downloadFlag, forgedReferrer } from "@/lib/download-context";

const CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const h = (init: Record<string, string>) => new Headers(init);

describe("forgedReferrer", () => {
  it("flags a bare origin, which no browser sends for a same-site click", () => {
    expect(forgedReferrer("https://glyn.dev")).toBe(true);
    expect(forgedReferrer("http://glyn.dev")).toBe(true);
  });
  it("flags the download URL naming itself", () => {
    expect(forgedReferrer("http://glyn.dev/api/download/ou-pairs")).toBe(true);
    expect(forgedReferrer("https://glyn.dev/api/resume")).toBe(true);
  });
  it("keeps real page referrers and a missing one", () => {
    expect(forgedReferrer("https://glyn.dev/")).toBe(false);
    expect(forgedReferrer("https://glyn.dev/research/ou-pairs")).toBe(false);
    expect(forgedReferrer("https://scholar.google.com/scholar?q=x")).toBe(
      false,
    );
    expect(forgedReferrer(null)).toBe(false);
  });
});

describe("downloadFlag", () => {
  it("passes a browser click from a page", () => {
    expect(
      downloadFlag(
        h({ "user-agent": CHROME, referer: "https://glyn.dev/research" }),
      ),
    ).toBeUndefined();
  });
  it("passes a browser with no referrer (a pasted link)", () => {
    expect(downloadFlag(h({ "user-agent": CHROME }))).toBeUndefined();
  });
  it("tags crawlers and scripts as agent", () => {
    expect(
      downloadFlag(
        h({ "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }),
      ),
    ).toBe("agent");
    expect(downloadFlag(h({ "user-agent": "python-requests/2.31" }))).toBe(
      "agent",
    );
    expect(downloadFlag(h({}))).toBe("agent");
  });
  it("tags a forged referrer", () => {
    expect(
      downloadFlag(h({ "user-agent": CHROME, referer: "https://glyn.dev" })),
    ).toBe("referrer");
  });
  it("tags the owner's own browser", () => {
    expect(
      downloadFlag(h({ "user-agent": CHROME, cookie: "a=1; gf_self=1" })),
    ).toBe("self");
  });
});
