import { describe, expect, it } from "vitest";

import {
  NEW_RECORD,
  adminOrder,
  cleanStory,
  branchesOf,
  connectionProblem,
  drawnBranches,
  graphBranches,
  endsAfter,
  evidenceSchema,
  experienceDateSchema,
  formatWhen,
  hiddenBy,
  keyedParts,
  proofOf,
  stackOf,
  storyParts,
  toRow,
  type ExperienceRecord,
  type LinkedProject,
} from "@/lib/experience";

const record = (id: string, change: Partial<ExperienceRecord> = {}): ExperienceRecord => ({
  id,
  slug: id,
  kind: "project",
  title: id,
  summary: "What it was",
  organisation: null,
  date: "2026-07",
  ended: null,
  parent_id: null,
  branch_id: null,
  story: [],
  team_size: null,
  highlights: NEW_RECORD.highlights,
  tech_stack: [],
  topics: [],
  keywords: [],
  status: "published",
  updated_at: "2026-12-29T00:00:00Z",
  project: null,
  paper: null,
  post: null,
  links: [],
  ...change,
});

const project = (change: Partial<LinkedProject> = {}): LinkedProject => ({
  id: "p",
  slug: "jonz",
  title: "Jonz",
  status: "published",
  github_url: "https://github.com/jonzapp/jonz",
  live_url: "https://jonz.app",
  tech_stack: ["Expo"],
  ...change,
});

describe("dates", () => {
  it("takes a year or a year and month, and nothing else", () => {
    for (const ok of ["2026", "2026-07", " 1999-12 "]) expect(experienceDateSchema.safeParse(ok).success).toBe(true);
    for (const bad of ["", "26", "2026-13", "2026-7", "2026-07-01", "July 2026"])
      expect(experienceDateSchema.safeParse(bad).success).toBe(false);
    expect(formatWhen("2026-07")).toBe("Jul 2026");
    expect(formatWhen("2026")).toBe("2026");
  });

  it("compares a bare year at its widest", () => {
    expect(endsAfter("2016-09", "2021-05")).toBe(true);
    expect(endsAfter("2016-09", "2016")).toBe(true);
    expect(endsAfter("2016", "2016-01")).toBe(true);
    expect(endsAfter("2016-09", "2016-08")).toBe(false);
  });
});

describe("keyedParts", () => {
  const now = [{ key: "problem", label: "The problem", type: "text" as const }];

  it("keeps a part's key when its label is reworded", () => {
    expect(keyedParts([{ key: "problem", label: "What was wrong", type: "text" }], now)[0].key).toBe("problem");
  });
  it("finds the key again by label, and makes one for a new part", () => {
    expect(
      keyedParts([{ label: "The problem", type: "text" }, { label: "My part!", type: "text" }], now).map((p) => p.key),
    ).toEqual(["problem", "my-part"]);
  });
  it("never gives two parts one key", () => {
    const keys = keyedParts([
      { key: "my-part", label: "A", type: "text" },
      { label: "My part", type: "text" },
      { label: "???", type: "text" },
    ]).map((p) => p.key);
    expect(keys).toEqual(["my-part", "my-part-2", "part"]);
  });
});

describe("the story", () => {
  const kind = {
    parts: [
      { key: "problem", label: "The problem", type: "text" as const },
      { key: "what-changed", label: "What changed", type: "change" as const },
    ],
  };

  it("drops empty parts and half-filled pairs", () => {
    expect(
      cleanStory([
        { part: "problem", text: "", changes: [] },
        { part: "what-changed", text: "", changes: [{ before: "days", after: "minutes" }, { before: "x", after: "" }] },
      ]),
    ).toEqual([{ part: "what-changed", text: "", changes: [{ before: "days", after: "minutes" }] }]);
  });

  it("follows the kind's order, and keeps words from another kind at the end", () => {
    const parts = storyParts(kind, [
      { part: "the-brief", text: "Kept", changes: [] },
      { part: "problem", text: "Slow", changes: [] },
    ]);
    expect(parts.map((p) => [p.key, p.extra])).toEqual([
      ["problem", false],
      ["what-changed", false],
      ["the-brief", true],
    ]);
  });
});

describe("proof", () => {
  it("is what anyone can open: the project's links, the paper and its own links", () => {
    const { links, pages } = proofOf(
      record("jonz", {
        project: project(),
        links: [
          { label: "again", url: "https://jonz.app" },
          { label: "store", url: "https://example.com/app" },
        ],
      }),
    );
    expect(links.map((l) => l.label)).toEqual(["live", "code", "store"]);
    expect(pages).toEqual([{ label: "project page", href: "/projects/jonz" }]);
  });

  it("stops counting a link that no longer opens, and says which", () => {
    const r = record("jonz", { links: [{ label: "store", url: "https://example.com/app" }] });
    const gone = ["https://example.com/app"];
    expect(proofOf(r, gone)).toEqual({
      links: [],
      pages: [],
      broken: [{ label: "store", href: "https://example.com/app" }],
    });
    // Nothing about it reaches the site.
    expect(toRow(r, [], gone)).toMatchObject({ links: [], pages: [] });
    expect(JSON.stringify(toRow(r, [], gone))).not.toContain("example.com");
  });

  it("doesn't count his own post as proof", () => {
    const { links, pages } = proofOf(
      record("tools", { post: { id: "b", slug: "a-post", title: "A post", status: "published" } }),
    );
    expect(links).toEqual([]);
    expect(pages).toEqual([{ label: "A post", href: "/blog/a-post" }]);
  });

  it.each(["draft", "archived"] as const)("borrows nothing from a page that is %s", (status) => {
    const r = record("x", {
      project: project({ status }),
      paper: { id: "a", slug: "secret", title: "Secret", status },
      post: { id: "b", slug: "secret", title: "Secret", status },
    });
    expect(proofOf(r)).toEqual({ links: [], pages: [], broken: [] });
    expect(stackOf(r)).toEqual([]);
    expect(JSON.stringify(toRow(r, []))).not.toMatch(/secret|jonz/i);
  });

  it("lends nothing from a paper or post that waits for its date, or has none", () => {
    const at = (published_at: string | null) => {
      const page = { id: "x", slug: "x", title: "Soon", status: "published" as const, published_at };
      return proofOf({ project: null, paper: page, post: page, links: [] });
    };
    const none = { links: [], pages: [], broken: [] };
    expect(at(new Date(Date.now() + 86_400_000).toISOString())).toEqual(none);
    expect(at(null)).toEqual(none);
    // As Postgres writes it, with an offset rather than a Z.
    expect(at("2026-07-14T09:00:00+00:00")).toEqual({
      links: [{ label: "paper", href: "/research/x" }],
      pages: [{ label: "Soon", href: "/blog/x" }],
      broken: [],
    });
  });

  it("refuses the site's own pages and anything that isn't a web address", () => {
    const ok = (url: string) => evidenceSchema.safeParse({ label: "code", url }).success;
    expect(ok("https://github.com/glynfinck/trashbot")).toBe(true);
    expect(ok("https://pub-golf.glyn.dev")).toBe(true);
    for (const bad of ["https://glyn.dev/projects/jonz", "https://www.glyn.dev", "javascript:alert(1)", "jonz.app", ""])
      expect(ok(bad), bad).toBe(false);
  });
});

describe("a row", () => {
  it("keeps the search words back", () => {
    expect(JSON.stringify(toRow(record("x", { keywords: ["kx systems"] }), []))).not.toContain("kx systems");
  });
  it("uses its own stack before the project's", () => {
    expect(stackOf(record("x", { project: project() }))).toEqual(["Expo"]);
    expect(stackOf(record("x", { project: project(), tech_stack: ["q"] }))).toEqual(["q"]);
  });
});

describe("how records connect", () => {
  const kinds = [
    { slug: "role", career: true },
    { slug: "project", career: false },
  ];
  const named = (id: string, name: string, merged_into: string | null = null, split_from: string | null = null) => ({
    id,
    name,
    split_from,
    merged_into,
  });
  const branch = (merged_into: string | null = null) => named("b", "learning", merged_into);
  const all = [
    record("job", { kind: "role", date: "2022-01" }),
    record("course", { date: "2016", branch_id: "b" }),
    record("tool", { date: "2023", parent_id: "job" }),
  ];
  const having = (id: string, change: Partial<ExperienceRecord>) =>
    all.map((r) => (r.id === id ? { ...r, ...change } : r));
  const problem = (records = all, branches = [branch("job")]) => connectionProblem(records, branches, kinds);

  it("has nothing to say when they do", () => {
    expect(problem()).toBeNull();
    expect(problem(all, [branch()])).toBeNull();
  });

  it("refuses a loop, two places at once, and what isn't there", () => {
    expect(problem(having("job", { parent_id: "job" }))).toMatch(/under itself/);
    expect(problem(having("job", { parent_id: "tool" }))).toMatch(/already sits under/);
    expect(problem(having("course", { parent_id: "job" }))).toMatch(/not both/);
    expect(problem(having("tool", { parent_id: "gone" }))).toMatch(/no longer exists/);
    expect(problem(all, [])).toMatch(/no longer exists/);
    expect(problem(all, [branch(), named("c", "Learning")])).toMatch(/two branches called/);
  });

  it("only merges into a job or degree from after everything on the branch", () => {
    expect(problem(all, [branch("gone")])).toMatch(/no longer exists/);
    expect(problem(all, [branch("tool")])).toMatch(/isn't on the career line or a branch/);
    expect(problem(all, [branch("course")])).toMatch(/is on “learning” itself/);
    // A branch with nothing left on it goes, so where it led doesn't matter.
    expect(problem(all, [branch("job"), named("c", "empty", "tool", "gone")])).toBeNull();
    expect(problem(having("course", { date: "2022-01" }))).toMatch(/isn't from before/);
    expect(problem(having("course", { date: "2021-12" }))).toBeNull();
    // What sits under the course is on the branch too.
    const notes = (date: string) => [...all, record("notes", { date, parent_id: "course" })];
    expect(problem(notes("2023"))).toMatch(/“notes” .* isn't from before/);
    expect(problem(notes("2017"))).toBeNull();
  });

  it("knows the branch of what sits under a record on one", () => {
    const loop = [record("a", { parent_id: "z" }), record("z", { parent_id: "a" })];
    const on = branchesOf([...all, record("notes", { parent_id: "course" }), record("lost", { parent_id: "gone" }), ...loop]);
    expect(Object.fromEntries(on)).toEqual({ job: null, course: "b", tool: null, notes: "b", lost: null, a: null, z: null });
  });

  it("draws the branches with a record on the page, the one that started first first", () => {
    const branches = [branch("job"), named("c", "robots"), named("d", "empty")];
    const placed = adminOrder([...all, record("arm", { date: "2015", branch_id: "c" })], kinds.map((k) => ({ ...k, parts: [] })), branches);
    const rows = placed.filter((p) => p.lane !== null) as Parameters<typeof drawnBranches>[0];
    expect(drawnBranches(rows, graphBranches(branches)).map((b) => b.name)).toEqual(["robots", "learning"]);
  });

  describe("off another branch", () => {
    const more = [
      ...all,
      record("contest", { date: "2018", branch_id: "c" }),
      record("compiler", { date: "2020", branch_id: "b" }),
    ];
    const contests = (merged_into: string | null, split_from: string | null = "b") =>
      named("c", "contests", merged_into, split_from);

    it("can go back into that one, or into the career line", () => {
      expect(problem(more, [branch("job"), contests(null)])).toBeNull();
      expect(problem(more, [branch("job"), contests("compiler")])).toBeNull();
      expect(problem(more, [branch("job"), contests("job")])).toBeNull();
      expect(problem(more, [branch("job"), contests("course")])).toMatch(/“contest” .* isn't from before “course”/);
    });

    it("only leaves one that had started and hadn't merged yet", () => {
      expect(problem(more, [branch("job"), contests(null, "gone")])).toMatch(/no longer exists/);
      expect(problem(more, [branch("job"), contests(null, "c")])).toMatch(/from itself/);
      const early = more.map((r) => (r.id === "contest" ? { ...r, date: "2016" } : r));
      expect(problem(early, [branch("job"), contests(null)])).toMatch(/“learning” starts with “course”/);
      const late = more.map((r) => (r.id === "contest" ? { ...r, date: "2024" } : r));
      expect(problem(late, [branch("job"), contests(null)])).toMatch(/had merged into “job”/);
      expect(problem(late, [branch(), contests(null)])).toBeNull();
    });

    it("says on the page only what the page draws", () => {
      const drawn = (records: ExperienceRecord[]) =>
        drawnBranches(
          adminOrder(records, kinds.map((k) => ({ ...k, parts: [] })), [branch("job"), contests("compiler")]).filter(
            (p) => p.lane !== null,
          ) as Parameters<typeof drawnBranches>[0],
          graphBranches([branch("job"), contests("compiler")]),
        ).find((b) => b.id === "c");
      expect(drawn(more)).toMatchObject({ from: "b", into: "compiler" });
      expect(drawn(more.filter((r) => r.branch_id !== "b"))).toMatchObject({ from: null, into: null });
    });
  });

  it("lets nothing through that the graph wouldn't draw", () => {
    let seed = 11;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const date = () => `${2010 + rnd(16)}${rnd(4) ? `-${String(1 + rnd(12)).padStart(2, "0")}` : ""}`;
    const drawn = { from: 0, into: 0, nested: 0 };
    for (let n = 0; n < 1500; n++) {
      const records = [
        ...Array.from({ length: 1 + rnd(4) }, (_, i) => record(`j${i}`, { kind: "role", date: date() })),
        ...Array.from({ length: 4 + rnd(12) }, (_, i) => record(`t${i}`, { date: date(), branch_id: `b${i < 4 ? i : rnd(4)}` })),
      ];
      for (let i = rnd(6); i > 0; i--) {
        records.push(record(`u${i}`, { date: date(), parent_id: records[rnd(records.length)].id }));
      }
      let branches = [0, 1, 2, 3].map((i) => named(`b${i}`, `branch ${i}`));
      for (let i = 0; i < 24; i++) {
        const change = rnd(2)
          ? { split_from: `b${rnd(4)}` }
          : { merged_into: records[rnd(records.length)].id };
        const next = branches.map((b, k) => (k === i % 4 ? { ...b, ...change } : b));
        if (!connectionProblem(records, next, kinds)) branches = next;
      }
      const placed = adminOrder(records, kinds.map((k) => ({ ...k, parts: [] })), branches);
      const rows = placed.filter((p) => p.lane !== null) as Parameters<typeof drawnBranches>[0];
      const seen = drawnBranches(rows, graphBranches(branches));
      for (const b of branches) {
        const { id, name, split_from: from, merged_into: into } = b;
        expect(seen.find((d) => d.id === id)).toEqual({ id, name, from, into });
        if (from) drawn.from++;
        if (b.merged_into) drawn.into++;
        if (b.merged_into?.startsWith("t")) drawn.nested++;
      }
    }
    expect(Math.min(drawn.from, drawn.into, drawn.nested)).toBeGreaterThan(500);
  });
});

describe("the admin's list", () => {
  const kinds = [
    { slug: "role", career: true, parts: [] },
    { slug: "project", career: false, parts: [] },
  ];
  const records = [
    record("old", { status: "archived", date: "2027" }),
    record("job", { kind: "role", date: "2022", status: "draft" }),
    record("tool", { parent_id: "job", date: "2023" }),
    record("under-old", { parent_id: "old", date: "2025" }),
  ];

  it("follows the page, with archived records and what is under them last", () => {
    expect(adminOrder(records, kinds).map(({ rec, lane }) => [rec.id, lane])).toEqual([
      ["tool", 1],
      ["job", 0],
      ["old", null],
      ["under-old", null],
    ]);
    // The list draws the same lines as the page: the tool's branch ends at its job.
    expect(adminOrder(records, kinds)[0]).toMatchObject({ up: false, down: false, fork: true });
  });

  it("says what keeps a published record off the page", () => {
    expect(hiddenBy(records[2], records)?.id).toBe("job");
    expect(hiddenBy(records[2], records.map((r) => ({ ...r, status: "published" as const })))).toBeNull();
    const loop = [record("a", { parent_id: "b" }), record("b", { parent_id: "a" })];
    expect(hiddenBy(loop[0], loop)).toBeNull();
  });
});
