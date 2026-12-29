import { describe, expect, it } from "vitest";

import { arrange, sortKey, type GraphInput } from "@/lib/experience-graph";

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

  it("holds for 2,000 random sets of records", () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const date = () => `${2010 + rnd(18)}${rnd(4) ? `-${String(1 + rnd(12)).padStart(2, "0")}` : ""}`;
    for (let n = 0; n < 2000; n++) {
      const rows = Array.from({ length: rnd(5) }, (_, i) => job(`j${i}`, date()));
      for (let i = rnd(20); i > 0; i--) {
        rows.push(thing(`t${i}`, date(), rows.length && rnd(3) ? rows[rnd(rows.length)].id : null));
      }
      const placed = arrange(rows);
      // Everything appears once.
      expect(new Set(placed.map((p) => p.rec.id)).size).toBe(rows.length);
      expect(placed.length).toBe(rows.length);
      const at = new Map(placed.map((p, i) => [p.rec.id, i]));
      placed.forEach((p, i) => {
        // A record is always above what it sits under.
        if (p.rec.parent) expect(i).toBeLessThan(at.get(p.rec.parent)!);
        // A branch is one unbroken run, so two never run side by side or cross.
        if (p.lane && p.down) expect(placed[i + 1].lane).toBe(p.lane);
        if (p.lane && p.up) expect(placed[i - 1].lane).toBe(p.lane);
        if (p.lane) expect(p.fork).toBe(!p.down);
      });
      const main = placed.filter((p) => p.lane === 0).map((p) => sortKey(p.rec.date));
      expect(main).toEqual([...main].sort().reverse());
    }
  });
});
