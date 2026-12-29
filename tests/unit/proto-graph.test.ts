import { describe, expect, it } from "vitest";

import { arrange, key, type GraphInput } from "@/components/proto/graph";

const job = (id: string, date: string): GraphInput => ({ id, career: true, date });
const thing = (id: string, date: string, parent?: string): GraphInput => ({ id, career: false, date, parent });
const ids = (r: GraphInput[]) => arrange(r).map((p) => p.rec.id);

const base = [
  job("degree", "2016-09"),
  job("first", "2022-01"),
  job("senior", "2026-01"),
  thing("robot", "2017", "degree"),
  thing("tools", "2026-07", "senior"),
  thing("app", "2026-11"),
];

describe("arrange", () => {
  it("keeps each branch directly above what it came from", () => {
    expect(ids(base)).toEqual(["app", "tools", "senior", "first", "robot", "degree"]);
  });
  it("does not depend on the order the rows come back in", () => {
    expect(ids([...base].reverse())).toEqual(ids(base));
  });
  it("moves a record when its date changes", () => {
    expect(ids(base.map((r) => (r.id === "app" ? { ...r, date: "2023-05" } : r)))).toEqual([
      "tools", "senior", "app", "first", "robot", "degree",
    ]);
  });
  it("moves a record when its job changes", () => {
    const moved = arrange(base.map((r) => (r.id === "app" ? { ...r, parent: "first" } : r)));
    expect(moved.map((p) => p.rec.id)).toEqual(["tools", "senior", "app", "first", "robot", "degree"]);
    expect(moved.find((p) => p.rec.id === "app")?.lane).toBe(1);
  });
  it("starts a new stretch when a job is added", () => {
    expect(ids([...base, job("next", "2027-02")])[0]).toBe("next");
  });
  it("puts a job held during a degree on the degree's branch", () => {
    const placed = arrange([...base, { ...job("coop", "2018-05"), parent: "degree" }]);
    expect(placed.map((p) => p.rec.id).slice(-3)).toEqual(["coop", "robot", "degree"]);
    expect(placed.find((p) => p.rec.id === "coop")?.lane).toBe(1);
  });
  it("leaves out a record whose job is not published, and survives a loop", () => {
    expect(ids([...base, thing("orphan", "2025", "draft-job")])).toEqual(ids(base));
    expect(ids([...base, thing("a", "2025", "b"), thing("b", "2025", "a")])).toEqual(ids(base));
  });
  it("holds for 2,000 random sets of records", () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const date = () => `${2010 + rnd(18)}${rnd(4) ? `-${String(1 + rnd(12)).padStart(2, "0")}` : ""}`;
    for (let n = 0; n < 2000; n++) {
      const rows: GraphInput[] = Array.from({ length: rnd(5) }, (_, i) => job(`j${i}`, date()));
      for (let i = rnd(20); i > 0; i--) {
        rows.push(thing(`t${i}`, date(), rows.length && rnd(3) ? rows[rnd(rows.length)].id : undefined));
      }
      const placed = arrange(rows);
      // Everything appears once.
      expect(new Set(placed.map((p) => p.rec.id)).size).toBe(rows.length);
      expect(placed.length).toBe(rows.length);
      const at = new Map(placed.map((p, i) => [p.rec.id, i]));
      placed.forEach((p, i) => {
        // A record is always above its parent.
        if (p.rec.parent) expect(i).toBeLessThan(at.get(p.rec.parent)!);
        // A branch is one unbroken run, so two branches never run side by side or cross.
        if (p.lane && p.down) expect(placed[i + 1].lane).toBe(p.lane);
        if (p.lane && p.up) expect(placed[i - 1].lane).toBe(p.lane);
        if (p.lane) expect(p.fork).toBe(!p.down);
      });
      const main = placed.filter((p) => p.lane === 0).map((p) => key(p.rec.date));
      expect(main).toEqual([...main].sort().reverse());
    }
  });
});
