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
 * 5. Off a named branch: one can break off from another instead, and can lead
 *    to a record on another. Branches connected like that go by date among
 *    each other, so that what came first is below what came of it.
 *
 * Inside a branch the newest is first. When a job has several branches, the
 * one with the newest record is on top. Equal dates fall back to the slug, so
 * the same data always draws the same page.
 *
 * The first three kinds of line have a column each. A named branch runs
 * outside everything it passes, and outside the one it broke off from, so it
 * only ever crosses another named one, and only when the two overlap without
 * one being inside the other.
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

/**
 * A named branch. `from` is the id of the branch it broke off from, or null
 * for the career line. `into` is the id of what it led to: a job or degree, or
 * a record on another branch.
 */
export type GraphBranch = { id: string; name: string; from: string | null; into: string | null };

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
  /** The branch's oldest record: the line bends back to what it came from here. */
  fork: boolean;
  /** At a fork, the named branch it bends back to. Null: the career line. */
  base: BranchLine | null;
  /** Named branches that go by without stopping. */
  passing: BranchLine[];
  /** Named branches that merge here: this is what they led to. */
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

  /** Named branches that come from or lead to each other, by the first id among them. */
  const kin = new Map(branches.map((b) => [b.id, b.id]));
  const familyOf = (id: string): string => (kin.get(id) === id ? id : familyOf(kin.get(id)!));
  for (const { id, from, into } of branches) {
    const target = into ? byId.get(into) : undefined;
    const root = target ? rootOf(target) : null;
    for (const other of [from, root ? branchOf(root) : null]) {
      if (!other || !named.has(other)) continue;
      const [first, second] = [familyOf(id), familyOf(other)].sort();
      kin.set(second, first);
    }
  }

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
    if (!branch) {
      there.own.push(r);
      continue;
    }
    const family = familyOf(branch);
    there.named.set(family, [...(there.named.get(family) ?? []), r]);
  }

  const block = (rows: T[], lane: Lane): Placed<T>[] => {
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
      branch: lane === 3 ? branchOf(rootOf(rec)!) : null,
      up: i > 0,
      down: i < list.length - 1,
      fork: i === list.length - 1,
      base: null,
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
      ...[...named].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, rows]) => block(rows, 3)),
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
      base: null,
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

/** The rows a named branch's line runs through, counted from the top. */
type Span = {
  id: string;
  stops: number[];
  /** Its oldest record, where it bends back to what it came from. */
  bottom: number;
  /** Where it merges. */
  merge: number | null;
  /** The branch it breaks off from. */
  from: Span | null;
  top: number;
};

/** Runs each named branch's line from its oldest record, past what is between, to where it merges. */
function joinBranches<T extends GraphInput>(rows: Placed<T>[], branches: GraphBranch[]) {
  const spans = new Map<string, Span>();
  for (const { id, into } of branches) {
    const stops = rows.flatMap((row, i) => (row.branch === id ? [i] : []));
    if (stops.length === 0) continue;
    const target = rows.findIndex(
      ({ rec, lane, branch }) => rec.id === into && (lane === 0 || (lane === 3 && branch !== id)),
    );
    // Something from before the branch's newest record can't be what it led to.
    const merge = target >= 0 && target < stops[0] ? target : null;
    spans.set(id, { id, stops, bottom: stops.at(-1)!, merge, from: null, top: merge ?? stops[0] });
  }

  const cameFrom = new Map(branches.map((b) => [b.id, b.from]));
  for (const span of spans.values()) {
    // One that isn't on the page, such as a branch of drafts, stands aside for what it came from.
    const seen = new Set<string>();
    let at = cameFrom.get(span.id);
    while (at && !spans.has(at) && !seen.has(at)) {
      seen.add(at);
      at = cameFrom.get(at);
    }
    const from = at ? spans.get(at) : undefined;
    // It has to have started before, and not have merged by then.
    if (from && from.bottom > span.bottom && (from.merge ?? -1) < span.bottom) span.from = from;
  }
  // A branch that had stopped by then carries on up to what broke off from it.
  for (const { from, bottom } of spans.values()) {
    if (from && from.merge === null) from.top = Math.min(from.top, bottom);
  }

  /** The lines a branch has to be outside of. */
  const inside = ({ from, merge }: Span): Span[] => {
    const into = merge === null ? null : spans.get(rows[merge].branch ?? "");
    // Back in the career line while the one it came from goes on: inside that one, so as not to cross it.
    const slipsIn = from && merge !== null && !into && from.top < merge;
    return [into, slipsIn ? null : from].flatMap((span) => span ?? []);
  };
  // The shorter one goes inside, unless it came from or leads to the longer one.
  const waiting = [...spans.values()].sort(
    (a, b) => a.bottom - a.top - (b.bottom - b.top) || a.top - b.top || (a.id < b.id ? -1 : 1),
  );
  const columns = new Map<Span, number>();
  while (waiting.length > 0) {
    const ready = waiting.findIndex((span) => inside(span).every((other) => columns.has(other)));
    const [span] = waiting.splice(Math.max(ready, 0), 1);
    const between = rows.slice(span.top, span.bottom + 1).filter((row) => row.lane !== 3);
    const taken = [...columns].filter(([o]) => o.top <= span.bottom && o.bottom >= span.top);
    let column =
      1 +
      Math.max(
        0,
        ...between.map((row) => row.column),
        ...inside(span).map((other) => columns.get(other) ?? 0),
      );
    while (taken.some(([, other]) => other === column)) column++;
    columns.set(span, column);
  }

  for (const [span, column] of columns) {
    const { id, from, merge, top, bottom } = span;
    for (let i = top; i <= bottom; i++) {
      const row = rows[i];
      if (row.branch === id) {
        row.column = column;
        row.up = i > top;
        row.down = i < bottom;
        row.fork = i === bottom;
        if (row.fork && from) row.base = { branch: from.id, column: columns.get(from)! };
      } else if (i === merge) row.merges.push({ branch: id, column });
      // Its top, where it neither merges nor stops, is where another one breaks off from it.
      else if (i > top) row.passing.push({ branch: id, column });
    }
  }
}
