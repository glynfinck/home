/**
 * Where each experience record goes on the page, which is drawn like
 * `git log --graph`.
 *
 * Nothing about position is stored. It is worked out from what is true of
 * each record (`career`, from its kind, `date`, `parent` and `branch`) every
 * time, by the rule git uses: a branch is kept together, directly above what
 * it came from.
 *
 * 1. Career line: jobs and degrees that sit under nothing, by start date.
 * 2. Built there: anything under one of those, however deep. One branch per
 *    job or degree, directly above it.
 * 3. Own time: anything under nothing that is not a job or degree. One branch
 *    above the job or degree that was current on its date.
 * 4. A named branch: own-time records that belong together over the years,
 *    such as learning to program. Each still sits above the job or degree
 *    that was current on its date, but one line joins them all. It leaves the
 *    career line at its oldest record, and merges back at the job it led to,
 *    or just stops when it led to none.
 *
 * Inside a branch the newest is first. When a job has several branches, the
 * one with the newest record is on top. Equal dates fall back to the slug, so
 * the same data always draws the same page.
 *
 * The first three kinds of line have a column each. A named branch runs
 * outside everything it passes, so it only ever crosses another named one,
 * and only when the two overlap without one being inside the other.
 */
export type GraphInput = {
  id: string;
  slug: string;
  /** Whether this kind sits on the career line: jobs and degrees do. */
  career: boolean;
  /** `2026-07`, or `2026` when the month isn't known. Start for a career kind, finish for the rest. */
  date: string;
  /** The id of the record this one sits under. */
  parent: string | null;
  /** The id of the named branch it is on. Whatever sits under it is on it too. */
  branch?: string | null;
};

/** A named branch, and the id of the job or degree it led to. */
export type GraphBranch = { id: string; name: string; into: string | null };

/** 0 the career line, 1 built there, 2 own time, 3 a named branch. */
export type Lane = 0 | 1 | 2 | 3;

/** A named branch's line, in one row. */
export type BranchLine = { branch: string; column: number };

export type Placed<T> = {
  rec: T;
  lane: Lane;
  /** Which line from the left it is drawn on: its lane, but for a named branch. */
  column: number;
  /** The named branch it is on. */
  branch: string | null;
  /** The branch carries on to the row above / below. */
  up: boolean;
  down: boolean;
  /** The branch's oldest record: the line bends back to the career line here. */
  fork: boolean;
  /** Named branches that go by without stopping. */
  passing: BranchLine[];
  /** Named branches that merge here: this is the job or degree they led to. */
  merges: BranchLine[];
};

/** A year alone counts as the middle of that year. */
export const sortKey = (date: string) => (date.length === 4 ? `${date}-06` : date);

const newestFirst = (a: GraphInput, b: GraphInput) =>
  sortKey(b.date).localeCompare(sortKey(a.date)) || a.slug.localeCompare(b.slug);

/**
 * Every record in page order. One whose chain of parents is broken (a parent
 * that isn't in the list, such as a job still in draft) or circular is left
 * out, so it never shows up in the wrong place.
 */
export function arrange<T extends GraphInput>(
  records: T[],
  branches: GraphBranch[] = [],
): Placed<T>[] {
  const byId = new Map(records.map((r) => [r.id, r]));
  const named = new Set(branches.map((b) => b.id));

  /** The record at the top of the chain of parents; null if the chain is broken or circular. */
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

  /** The named branch it is on, if there is one by that id. */
  const branchOf = (r: T) => (r.branch && named.has(r.branch) ? r.branch : null);
  const onCareerLine = (r: T) => r.career && !r.parent && !branchOf(r);
  const career = records.filter(onCareerLine).sort(newestFirst);
  type Stretch = { built: T[]; own: T[]; named: Map<string, T[]> };
  const stretch = (): Stretch => ({ built: [], own: [], named: new Map() });
  /** What goes above each job or degree. */
  const above = new Map(career.map((c) => [c.id, stretch()]));
  /** What is from before the first one. */
  const before = stretch();

  for (const r of records) {
    if (onCareerLine(r)) continue;
    const root = rootOf(r);
    if (!root) continue;
    if (onCareerLine(root)) {
      above.get(root.id)!.built.push(r);
      continue;
    }
    const current = career.find((c) => sortKey(c.date) <= sortKey(root.date));
    const there = current ? above.get(current.id)! : before;
    const branch = branchOf(root);
    if (branch) there.named.set(branch, [...(there.named.get(branch) ?? []), r]);
    else there.own.push(r);
  }

  const block = (rows: T[], lane: Lane, branch: string | null = null): Placed<T>[] => {
    const ids = new Set(rows.map((r) => r.id));
    const under = (id: string | null) =>
      rows
        .filter((r) => (id === null ? !r.parent || !ids.has(r.parent) : r.parent === id))
        .sort(newestFirst);
    // A record under another record in the same branch sits directly above it.
    const walk = (r: T): T[] => [...under(r.id).flatMap(walk), r];
    const list = under(null).flatMap(walk);
    return list.map((rec, i) => ({
      rec,
      lane,
      column: lane,
      branch,
      up: i > 0,
      down: i < list.length - 1,
      fork: i === list.length - 1,
      passing: [],
      merges: [],
    }));
  };
  const newest = (rows: Placed<T>[]) =>
    rows.reduce((max, { rec }) => (sortKey(rec.date) > max ? sortKey(rec.date) : max), "");
  /** Everything in a stretch, the branch with the newest record on top. */
  const blocks = ({ built, own, named }: Stretch): Placed<T>[] =>
    [
      block(built, 1),
      block(own, 2),
      ...[...named].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, rows]) => block(rows, 3, id)),
    ]
      .map((rows) => ({ rows, newest: newest(rows) }))
      .sort((a, b) => b.newest.localeCompare(a.newest))
      .flatMap(({ rows }) => rows);

  const out: Placed<T>[] = [];
  for (const rec of career) {
    out.push(...blocks(above.get(rec.id)!));
    out.push({
      rec,
      lane: 0,
      column: 0,
      branch: null,
      up: out.length > 0,
      down: true,
      fork: false,
      passing: [],
      merges: [],
    });
  }
  out.push(...blocks(before));

  const last = out.at(-1);
  if (last?.lane === 0) last.down = false;
  joinBranches(out, branches);
  return out;
}

/** Runs each named branch's line from its oldest record, past what is between, to where it merges. */
function joinBranches<T extends GraphInput>(rows: Placed<T>[], branches: GraphBranch[]) {
  const spans = branches
    .flatMap(({ id, into }) => {
      const stops = rows.flatMap((row, i) => (row.branch === id ? [i] : []));
      if (stops.length === 0) return [];
      // A job from before the branch's newest record can't be what it led to.
      const job = into ? rows.findIndex(({ rec, lane }) => rec.id === into && lane === 0) : -1;
      const merge = job >= 0 && job < stops[0] ? job : null;
      return [{ id, stops, merge, top: merge ?? stops[0], bottom: stops.at(-1)! }];
    })
    // The shorter one goes inside.
    .sort((a, b) => a.bottom - a.top - (b.bottom - b.top) || a.top - b.top || (a.id < b.id ? -1 : 1));

  const taken: { column: number; top: number; bottom: number }[] = [];
  for (const { id, stops, merge, top, bottom } of spans) {
    const between = rows.slice(top, bottom + 1);
    const inside = Math.max(0, ...between.filter((r) => r.lane !== 3).map((r) => r.column));
    let column = inside + 1;
    while (taken.some((t) => t.column === column && t.top <= bottom && t.bottom >= top)) column++;
    taken.push({ column, top, bottom });

    for (let i = top; i <= bottom; i++) {
      const row = rows[i];
      if (i === merge) row.merges.push({ branch: id, column });
      else if (row.branch !== id) row.passing.push({ branch: id, column });
      else {
        row.column = column;
        row.up = i > top;
        row.down = i < bottom;
        row.fork = i === stops.at(-1);
      }
    }
  }
}
