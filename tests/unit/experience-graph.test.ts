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
const branch = (id: string, from: string | null, into: string | null): GraphBranch => ({
  id,
  name: id,
  from,
  into,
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
    const learning = branch("learning", null, "first");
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

  describe("a branch off another", () => {
    const on = (id: string, date: string, branch: string) => ({ ...thing(id, date), branch });
    // Off learning to program came contests, while learning went on.
    const story = [
      job("degree", "2016-09"),
      job("first", "2022-01"),
      on("c-course", "2017", "learning"),
      on("euler", "2018", "learning"),
      on("contest", "2019", "contests"),
      on("compiler", "2020", "learning"),
      on("finals", "2021-03", "contests"),
      on("website", "2021-08", "learning"),
    ];
    const place = (from: string | null, into: string | null, learnt: string | null = "first") => {
      const placed = arrange(story, [branch("learning", null, learnt), branch("contests", from, into)]);
      return { placed, row: (id: string) => placed.find((p) => p.rec.id === id)! };
    };

    it("goes by date among the ones it is connected to, and bends back to what it came from", () => {
      const { placed, row } = place("learning", null);
      expect(placed.map((p) => p.rec.id)).toEqual([
        "first", "website", "finals", "compiler", "contest", "euler", "c-course", "degree",
      ]);
      const learning = { branch: "learning", column: 1 };
      expect(row("contest")).toMatchObject({ column: 2, fork: true, base: learning, passing: [learning] });
      expect(row("c-course")).toMatchObject({ column: 1, fork: true, base: null });
      expect(row("finals")).toMatchObject({ column: 2, up: false, down: true });
    });

    it("merges back into the branch it came from", () => {
      const { row } = place("learning", "website");
      expect(row("website")).toMatchObject({ column: 1, merges: [{ branch: "contests", column: 2 }] });
      expect(row("finals").up).toBe(true);
      expect(row("first").merges).toEqual([{ branch: "learning", column: 1 }]);
    });

    it("merges into the career line instead, beside the one it came from", () => {
      const { row } = place("learning", "first");
      expect(row("first").merges).toEqual([
        { branch: "learning", column: 1 },
        { branch: "contests", column: 2 },
      ]);
    });

    it("goes inside the one it came from when that one carries on past where it merges", () => {
      const later = [...story, job("senior", "2025"), on("talk", "2023", "learning")];
      const placed = arrange(later, [
        branch("learning", null, "senior"),
        branch("contests", "learning", "first"),
      ]);
      const first = placed.find((p) => p.rec.id === "first")!;
      expect(first.merges).toEqual([{ branch: "contests", column: 1 }]);
      expect(first.passing).toEqual([{ branch: "learning", column: 2 }]);
    });

    it("takes over from one that had stopped", () => {
      const placed = arrange(
        [job("degree", "2016"), on("course", "2017", "a"), job("first", "2019"), on("app", "2021", "b")],
        [branch("a", null, null), branch("b", "a", null)],
      );
      expect(placed.map((p) => p.rec.id)).toEqual(["app", "first", "course", "degree"]);
      const a = { branch: "a", column: 1 };
      expect(placed[0]).toMatchObject({ column: 2, base: a, passing: [] });
      expect(placed[1].passing).toEqual([a]);
      expect(placed[2]).toMatchObject({ column: 1, up: true });
    });

    it("leaves the career line when the other one hadn't started, or had merged by then", () => {
      const early = [job("degree", "2015"), on("x", "2016", "b"), on("y", "2017", "a")];
      const base = (records: GraphInput[], branches: GraphBranch[], id: string) =>
        arrange(records, branches).find((p) => p.rec.id === id)!.base;
      expect(base(early, [branch("a", null, null), branch("b", "a", null)], "x")).toBeNull();
      const over = [job("degree", "2015"), on("x", "2016", "a"), job("first", "2018"), on("y", "2020", "b")];
      expect(base(over, [branch("a", null, "first"), branch("b", "a", null)], "y")).toBeNull();
    });

    it("stands on what a branch came from when that one isn't on the page", () => {
      const placed = arrange(
        [job("degree", "2015"), on("x", "2016", "a"), on("z", "2020", "c")],
        [branch("a", null, null), branch("b", "a", null), branch("c", "b", null)],
      );
      expect(placed[0]).toMatchObject({ rec: { id: "z" }, base: { branch: "a" } });
    });
  });

  it("holds for 3,000 random sets of records", () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const date = () => `${2010 + rnd(18)}${rnd(4) ? `-${String(1 + rnd(12)).padStart(2, "0")}` : ""}`;
    let nested = 0;
    for (let n = 0; n < 3000; n++) {
      const rows = Array.from({ length: rnd(5) }, (_, i) => job(`j${i}`, date()));
      for (let i = rnd(20); i > 0; i--) {
        const parent = rows.length && rnd(3) ? rows[rnd(rows.length)].id : null;
        rows.push({ ...thing(`t${i}`, date(), parent), branch: !parent && rnd(3) ? `b${rnd(4)}` : null });
      }
      // Any branch may claim to come from any other, and to lead to any record: most can't be true.
      const branches = [0, 1, 2, 3].map((i) =>
        branch(`b${i}`, rnd(3) ? `b${rnd(4)}` : null, rnd(3) ? `${rnd(2) ? "j" : "t"}${rnd(5)}` : null),
      );
      const placed = arrange(rows, branches);
      expect(arrange([...rows].reverse(), [...branches].reverse()).map((p) => [p.rec.id, p.column])).toEqual(
        placed.map((p) => [p.rec.id, p.column]),
      );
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
        if (!p.fork) expect(p.base).toBeNull();
        // No two lines share a place in a row. Where one merges, it is that row they share.
        const lines = new Map([...p.passing, ...p.merges, ...(p.base ? [p.base] : [])].map((l) => [l.branch, l.column]));
        const columns = [p.column, ...lines.values()];
        expect(new Set(columns).size).toBe(columns.length);
        // The career line and what was built there keep their columns, inside the named branches.
        if (p.lane < 3) expect(p.column).toBe(p.lane);
        if (p.lane < 3) for (const l of p.passing) expect(l.column).toBeGreaterThan(p.column);
        // What one breaks off from is there to be left: it goes on below.
        if (p.base) {
          nested++;
          const below = placed[i + 1];
          const stop = below.branch === p.base.branch && below.up && below.column === p.base.column;
          expect(stop || below.passing.some((l) => l.branch === p.base!.branch)).toBe(true);
        }
      });
      // A named branch is one unbroken line in one column, from its fork to where it merges or stops,
      // or to where another one breaks off from its end.
      for (const { id, into } of branches) {
        const cells = placed.flatMap((p, i) => {
          const line = [...p.passing, ...p.merges, ...(p.base ? [p.base] : [])].find((l) => l.branch === id);
          return p.branch === id ? [[i, p.column]] : line ? [[i, line.column]] : [];
        });
        if (cells.length === 0) continue;
        expect(new Set(cells.map(([, column]) => column)).size).toBe(1);
        expect(cells.map(([i]) => i)).toEqual(cells.map((_, k) => cells[0][0] + k));
        const merge = placed.find((p) => p.merges.some((l) => l.branch === id));
        const top = placed[cells[0][0]];
        if (merge) {
          expect(merge.rec.id).toBe(into);
          expect(merge).toBe(top);
        } else expect([top.branch, top.base?.branch]).toContain(id);
        expect(placed[cells.at(-1)![0]]).toMatchObject({ branch: id, fork: true });
        for (const [i] of cells) if (placed[i].branch === id) expect(placed[i].up).toBe(placed[i] !== top);
      }
      const main = placed.filter((p) => p.lane === 0).map((p) => sortKey(p.rec.date));
      expect(main).toEqual([...main].sort().reverse());
    }
    expect(nested).toBeGreaterThan(300);
  });
});
