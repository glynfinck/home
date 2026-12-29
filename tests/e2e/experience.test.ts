import { describe, expect, it } from "vitest";

// The public Experience page over HTTP, on the records in supabase/seed.sql.
// The site reads with the service role, which RLS doesn't filter, so what
// keeps a draft off the page is the reader itself (lib/data/experience.ts).
const BASE = "http://localhost:3000";
const text = (path: string) => fetch(`${BASE}${path}`).then((r) => r.text());

const SECRETS = ["Secret draft record", "Secret draft job", "Built at the secret job", "draft-example"];

describe("the experience page", () => {
  it("shows the published records in the graph's order", async () => {
    const html = await text("/experience");
    const at = ["pairs-paper", "faster-builds", "first-job", "maths-puzzles", "first-program", "robot", "degree"].map((slug) =>
      html.indexOf(`id="${slug}"`),
    );
    expect(Math.min(...at)).toBeGreaterThan(0);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(html).toContain("55 minutes");
    expect(html).toContain('href="/projects/calvin"');
    expect(html).toContain('href="/research/ou-pairs-limits-of-arbitrage"');
    // The side branch, named at its newest record and at the job it led to.
    expect(html.match(/learning to program/g)!.length).toBeGreaterThan(2);
  });

  it("keeps drafts out of the page, the search and the sitemap", async () => {
    for (const path of ["/experience", "/api/search-index", "/sitemap.xml"]) {
      const body = await text(path);
      // A draft, a draft job, a published record under that job, and the
      // unpublished post a published record points at.
      for (const secret of SECRETS) expect(body, `${path}: ${secret}`).not.toContain(secret);
    }
  });

  it("is linked from every page once something is published", async () => {
    for (const path of ["/", "/about", "/blog", "/no-such-page"]) {
      expect(await text(path), path).toContain('href="/experience"');
    }
    expect(await text("/sitemap.xml")).toContain("/experience</loc>");
  });

  it("is in the search by its own words, unless a project or paper page tells it", async () => {
    const { items } = (await fetch(`${BASE}/api/search-index`).then((r) => r.json())) as {
      items: { group: string; href: string; keywords: string[] }[];
    };
    const found = items.filter((item) => item.group === "Experience");
    const hrefs = found.map((item) => item.href);
    expect(hrefs).toEqual(expect.arrayContaining(["/experience#first-job", "/experience#faster-builds"]));
    expect(hrefs).not.toContain("/experience#robot");
    expect(hrefs).not.toContain("/experience#pairs-paper");
    expect(found.find((item) => item.href.endsWith("#first-job"))?.keywords).toContain("time-series database");
  });
});
