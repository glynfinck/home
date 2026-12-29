/**
 * Where each experience record goes on the Branches page.
 *
 * Nothing about position is stored. The page is worked out from three fields
 * (`kind`, `date`, `parent`) every time it renders, by the rule `git log
 * --graph` uses: a branch is kept together, directly above what it came from.
 *
 * 1. Career line: jobs and degrees that sit under nothing, by start date.
 * 2. Built there: anything under one of those, however deep. One branch per
 *    job or degree, directly above it.
 * 3. Own time: anything under nothing that is not a job or degree. One branch
 *    above the job or degree that was current on its date.
 *
 * Inside a branch the newest is first. When a job has both branches, the one
 * with the newest record is on top. Equal dates fall back to the id, so the
 * same data always draws the same page.
 */
export type GraphInput = {
  id: string;
  /** Whether this kind sits on the career line: jobs and degrees do. */
  career: boolean;
  /** `2026-07`, or `2026` when the month isn't known. Start for a career kind, finish for the rest. */
  date: string;
  parent?: string;
};
export type Lane = 0 | 1 | 2;
export type Placed<T> = {
  rec: T;
  lane: Lane;
  /** The branch carries on to the row above / below. */
  up: boolean;
  down: boolean;
  /** The branch's oldest record: the line bends back to the career line here. */
  fork: boolean;
};

/** A year alone counts as the middle of that year. */
export const key = (date: string) => (date.length === 4 ? `${date}-06` : date);
const newestFirst = (a: GraphInput, b: GraphInput) =>
  key(b.date).localeCompare(key(a.date)) || a.id.localeCompare(b.id);

export function arrange<T extends GraphInput>(records: T[]): Placed<T>[] {
  const byId = new Map(records.map((r) => [r.id, r]));

  /** The record at the top of the chain of parents; null if the chain is broken (a parent still in draft) or circular. */
  const rootOf = (r: T): T | null => {
    const seen = new Set<string>();
    let at = r;
    while (at.parent) {
      if (seen.has(at.id)) return null;
      seen.add(at.id);
      const next = byId.get(at.parent);
      if (!next) return null;
      at = next;
    }
    return at;
  };

  const career = records.filter((r) => r.career && !r.parent).sort(newestFirst);
  const built = new Map<string, T[]>(career.map((c) => [c.id, []]));
  const own = new Map<string, T[]>([...career.map((c): [string, T[]] => [c.id, []]), ["", []]]);

  for (const r of records) {
    const root = rootOf(r);
    if (!root || (r.career && !r.parent)) continue;
    if (built.has(root.id)) built.get(root.id)!.push(r);
    else {
      const current = career.find((c) => key(c.date) <= key(root.date));
      own.get(current?.id ?? "")!.push(r);
    }
  }

  const branch = (rows: T[], lane: Lane): Placed<T>[] => {
    const ids = new Set(rows.map((r) => r.id));
    const under = (id: string | null) =>
      rows.filter((r) => (id === null ? !r.parent || !ids.has(r.parent) : r.parent === id)).sort(newestFirst);
    // A record under another record in the same branch sits directly above it.
    const walk = (r: T): T[] => [...under(r.id).flatMap(walk), r];
    const list = under(null).flatMap(walk);
    return list.map((rec, i) => ({
      rec,
      lane,
      up: i > 0,
      down: i < list.length - 1,
      fork: i === list.length - 1,
    }));
  };
  const newest = (rows: T[]) => rows.reduce((m, r) => (key(r.date) > m ? key(r.date) : m), "");

  const out: Placed<T>[] = [];
  for (const c of [...career, null]) {
    const b = c ? built.get(c.id)! : [];
    const o = own.get(c?.id ?? "")!;
    const blocks = [branch(b, 1), branch(o, 2)];
    if (newest(o) > newest(b)) blocks.reverse();
    out.push(...blocks.flat());
    if (c) out.push({ rec: c, lane: 0, up: out.length > 0, down: true, fork: false });
  }
  const last = out.at(-1);
  if (last?.lane === 0) last.down = false;
  return out;
}
