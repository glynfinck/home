import { describe, expect, it } from "vitest";

import { arrange, sortKey, type GraphBranch, type GraphInput } from "@/lib/experience-graph";

const job = (id: string, date: string, parent: string | null = null): GraphInput => ({
  id,
  slug: id,
  career: true,
  date,
  parent,
});
const thing = (id: string, date: string, parent: string | null = null): GraphInput => ({
  ...job(id, date, parent),
  career: false,
});
const ids = (records: GraphInput[]) => arrange(records).map((p) => p.rec.id);

const base = [
  job("degree", "2016-09"),
  job("first", "2022-01"),
  job("senior", "2026-01"),
  thing("robot", "2017", "degree"),
  thing("tools", "2026-07", "senior"),
  thing("app", "2026-11"),
];
const having = (id: string, change: Partial<GraphInput>) =>
  base.map((r) => (r.id === id ? { ...r, ...change } : r));

describe("arrange", () => {
  it("keeps each branch directly above what it came from", () => {
    expect(ids(base)).toEqual(["app", "tools", "senior", "first", "robot", "degree"]);
  });

  it("doesn't depend on the order the rows come back in", () => {
    expect(ids([...base].reverse())).toEqual(ids(base));
    const tied = [...base, thing("zebra", "2026-11"), thing("ant", "2026-11")];
    expect(ids(tied).slice(0, 3)).toEqual(["ant", "app", "zebra"]);
    expect(ids([...tied].reverse())).toEqual(ids(tied));
  });

  it("moves a record when its date changes", () => {
    expect(ids(having("app", { date: "2023-05" }))).toEqual([
      "tools",
      "senior",
      "app",
      "first",
      "robot",
      "degree",
    ]);
  });

  it("moves a record when its job changes", () => {
    const moved = arrange(having("app", { parent: "first" }));
    expect(moved.map((p) => p.rec.id)).toEqual(["tools", "senior", "app", "first", "robot", "degree"]);
    expect(moved.find((p) => p.rec.id === "app")?.lane).toBe(1);
  });

  it("starts a new stretch when a job is added", () => {
    expect(ids([...base, job("next", "2027-02")])[0]).toBe("next");
  });

  it("puts a job held during a degree on the degree's branch", () => {
    const placed = arrange([...base, job("coop", "2018-05", "degree")]);
    expect(placed.map((p) => p.rec.id).slice(-3)).toEqual(["coop", "robot", "degree"]);
    expect(placed.find((p) => p.rec.id === "coop")?.lane).toBe(1);
  });

  it("leaves out a record whose job isn't there, and survives a loop", () => {
    expect(ids([...base, thing("orphan", "2025", "draft-job")])).toEqual(ids(base));
    expect(ids([...base, thing("a", "2025", "b"), thing("b", "2025", "a")])).toEqual(ids(base));
  });

  it("draws something from before the first job at the bottom", () => {
    const placed = arrange([...base, thing("early", "2014")]);
    expect(placed.at(-1)).toMatchObject({ rec: { id: "early" }, lane: 2 });
  });

  describe("a named branch", () => {
    const learning: GraphBranch = { id: "learning", name: "learning to program", into: "first" };
    const on = (id: string, date: string, branch = "learning") => ({ ...thing(id, date), branch });
    const story = [...base, job("uvic", "2015-09"), on("c-course", "2016"), on("euler", "2017-08")];

    it("leaves at its oldest record, passes what is between and merges where it led", () => {
      const placed = arrange(story, [learning]);
      expect(placed.map((p) => p.rec.id)).toEqual([
        "app", "tools", "senior", "first", "euler", "robot", "degree", "c-course", "uvic",
      ]);
      const row = (id: string) => placed.find((p) => p.rec.id === id)!;
      const line = { branch: "learning", column: 2 };
      expect(row("first").merges).toEqual([line]);
      expect(row("euler")).toMatchObject({ lane: 3, column: 2, up: true, down: true, fork: false });
      expect(row("robot").passing).toEqual([line]);
      expect(row("degree").passing).toEqual([line]);
      expect(row("c-course")).toMatchObject({ lane: 3, column: 2, up: true, down: false, fork: true });
      expect(row("uvic")).toMatchObject({ passing: [], merges: [] });
    });

    it("just stops when it led to nothing, or to a job from before it was over", () => {
      for (const into of [null, "degree", "robot", "a-draft-job"]) {
        const placed = arrange(story, [{ ...learning, into }]);
        expect(placed.flatMap((p) => p.merges)).toEqual([]);
        expect(placed.find((p) => p.rec.id === "euler")!.up).toBe(false);
      }
    });

    it("is his own time when the branch isn't there, and a job on one is off the career line", () => {
      expect(arrange(story).find((p) => p.rec.id === "euler")).toMatchObject({ lane: 2, branch: null });
      const side = { ...job("side-job", "2018"), branch: "learning" };
      expect(arrange([...story, side], [learning]).find((p) => p.rec.id === "side-job")!.lane).toBe(3);
    });

    it("takes what sits under its records along", () => {
      const placed = arrange([...story, thing("spin-off", "2018", "euler")], [learning]);
      expect(placed.find((p) => p.rec.id === "spin-off")).toMatchObject({ lane: 3, branch: "learning" });
    });
  });

  it("holds for 2,000 random sets of records", () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const date = () => `${2010 + rnd(18)}${rnd(4) ? `-${String(1 + rnd(12)).padStart(2, "0")}` : ""}`;
    for (let n = 0; n < 2000; n++) {
      const rows = Array.from({ length: rnd(5) }, (_, i) => job(`j${i}`, date()));
      for (let i = rnd(20); i > 0; i--) {
        const parent = rows.length && rnd(3) ? rows[rnd(rows.length)].id : null;
        rows.push({ ...thing(`t${i}`, date(), parent), branch: !parent && rnd(2) ? `b${rnd(3)}` : null });
      }
      const branches = [0, 1, 2].map((i) => ({ id: `b${i}`, name: `b${i}`, into: rnd(3) ? `j${rnd(5)}` : null }));
      const placed = arrange(rows, branches);
      // Everything appears once.
      expect(new Set(placed.map((p) => p.rec.id)).size).toBe(rows.length);
      expect(placed.length).toBe(rows.length);
      const at = new Map(placed.map((p, i) => [p.rec.id, i]));
      placed.forEach((p, i) => {
        // A record is always above what it sits under.
        if (p.rec.parent) expect(i).toBeLessThan(at.get(p.rec.parent)!);
        // A branch is one unbroken run, so two never run side by side or cross.
        const own = p.lane === 1 || p.lane === 2;
        if (own && p.down) expect(placed[i + 1].lane).toBe(p.lane);
        if (own && p.up) expect(placed[i - 1].lane).toBe(p.lane);
        if (p.lane) expect(p.fork).toBe(!p.down);
        // No two lines share a place in a row. Where one merges, it is the job's row they share.
        const columns = [p.column, ...[...p.passing, ...p.merges].map((l) => l.column)];
        expect(new Set(columns).size).toBe(columns.length);
        // The career line and what was built there keep their columns, inside the named branches.
        if (p.lane < 3) expect(p.column).toBe(p.lane);
        if (p.lane < 3) for (const l of p.passing) expect(l.column).toBeGreaterThan(p.column);
      });
      // A named branch is one unbroken line in one column, from its fork to where it merges or stops.
      for (const { id, into } of branches) {
        const cells = placed.flatMap((p, i) => {
          const line = [...p.passing, ...p.merges].find((l) => l.branch === id);
          return p.branch === id ? [[i, p.column]] : line ? [[i, line.column]] : [];
        });
        if (cells.length === 0) continue;
        expect(new Set(cells.map(([, column]) => column)).size).toBe(1);
        expect(cells.map(([i]) => i)).toEqual(cells.map((_, k) => cells[0][0] + k));
        const merge = placed.find((p) => p.merges.some((l) => l.branch === id));
        if (merge) expect(merge.rec.id).toBe(into);
        else expect(placed[cells[0][0]].branch).toBe(id);
        expect(placed[cells.at(-1)![0]]).toMatchObject({ branch: id, fork: true });
      }
      const main = placed.filter((p) => p.lane === 0).map((p) => sortKey(p.rec.date));
      expect(main).toEqual([...main].sort().reverse());
    }
  });
});
