"use client";

import * as React from "react";
import Link from "@/components/site/link";
import { useRouter } from "next/navigation";
import { GitMerge, Redo2, SquarePen, Undo2, X } from "lucide-react";
import { toast } from "sonner";

import {
  DetailSection,
  EditorHeader,
  EditorPage,
  Field,
  Segmented,
  useShortcuts,
  useUnsavedGuard,
} from "@/components/admin/editor-shell";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  BranchName,
  LANE_COLOR,
  LANE_NAMES,
  colorsOf,
  columnsOf,
  railOf,
  withColors,
} from "@/components/site/experience/branch-rows";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { connectExperience } from "@/lib/actions/admin";
import {
  branchesOf,
  connectionProblem,
  drawnBranches,
  formatWhen,
  graphBranches,
  type ExperienceBranch,
  type ExperienceKind,
  type ExperienceRecord,
} from "@/lib/experience";
import { arrange, sortKey, type Placed } from "@/lib/experience-graph";
import { cn } from "@/lib/utils";

/** What the graph editor needs to know of a record. */
export type GraphRecord = Pick<
  ExperienceRecord,
  "id" | "slug" | "title" | "kind" | "date" | "organisation" | "parent_id" | "branch_id" | "status"
>;
type Kind = Pick<ExperienceKind, "slug" | "name" | "career">;

/** Everything here can change: where each record sits, and the branches. */
type Graph = {
  places: Record<string, { parent_id: string | null; branch_id: string | null }>;
  branches: ExperienceBranch[];
};
type Picked = { sort: "record" | "branch"; id: string } | null;

const ROW = 52;
const MORPH_MS = 320;

/**
 * The Experience page's graph with handles on it: what each record sits
 * under, which branch it is on, and where a branch breaks off and merges. It
 * is drawn by the page's own rule, so what moves here is what will move there.
 * Dates decide the order, which is why nothing can be dragged up or down in
 * time.
 *
 * Every change can also be made from the panel, with a keyboard or a thumb.
 */
export function ExperienceGraphEditor({
  records,
  branches,
  kinds,
}: {
  records: GraphRecord[];
  branches: ExperienceBranch[];
  kinds: Kind[];
}) {
  const router = useRouter();
  const start = React.useMemo<Graph>(
    () => ({
      places: Object.fromEntries(
        records.map(({ id, parent_id, branch_id }) => [id, { parent_id, branch_id }]),
      ),
      branches,
    }),
    [records, branches],
  );
  const [saved, setSaved] = React.useState(start);
  const [history, setHistory] = React.useState({ steps: [start], at: 0 });
  const [picked, setPicked] = React.useState<Picked>(null);
  const [view, setView] = React.useState<"all" | "site">("all");
  const [before, setBefore] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  const graph = history.steps[history.at];
  const changes = changesOf(saved, graph, records);
  const dirty = changes.length > 0;
  useUnsavedGuard(dirty);

  function change(next: Graph) {
    setBefore(false);
    setHistory(({ steps, at }) => ({ steps: [...steps.slice(0, at + 1), next], at: at + 1 }));
  }
  /** Takes the place of the last step, for typing a name letter by letter. */
  function amend(next: Graph) {
    setHistory(({ steps, at }) => ({ steps: [...steps.slice(0, at), next], at }));
  }
  const step = (by: number) => {
    setBefore(false);
    setHistory((h) => ({ ...h, at: Math.min(h.steps.length - 1, Math.max(0, h.at + by)) }));
  };

  /** The records as a graph has them, for the rules and the drawing. */
  const placedIn = (g: Graph) => records.map((r) => ({ ...r, ...g.places[r.id] }));
  const problemIn = (g: Graph) => connectionProblem(placedIn(g), g.branches, kinds);
  // What was wrong before, such as after a record was deleted, is no reason to refuse a change.
  const problem = (g: Graph) => {
    const wrong = problemIn(g);
    return wrong === problemIn(saved) ? null : wrong;
  };
  const branchOn = branchesOf(placedIn(graph));

  function save() {
    const wrong = problem(graph);
    if (wrong) {
      toast.error(wrong);
      return;
    }
    // The page shows the name, so it can't be the one a new branch starts with.
    const unnamed = graph.branches.find((b) => isUnnamed(b.name));
    if (unnamed) {
      toast.error("Give the new branch a name first");
      setPicked({ sort: "branch", id: unnamed.id });
      return;
    }
    startTransition(async () => {
      const result = await connectExperience({
        branches: graph.branches.filter((b) => records.some((r) => graph.places[r.id].branch_id === b.id)),
        records: records.flatMap(({ id }) =>
          samePlace(saved.places[id], graph.places[id]) ? [] : [{ id, ...graph.places[id] }],
        ),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSaved(graph);
      toast.success("Graph saved");
      router.refresh();
    });
  }
  useShortcuts({ s: save, z: () => step(-1) });

  const shown = before ? saved : graph;
  const career = new Set(kinds.filter((k) => k.career).map((k) => k.slug));
  const placed = arrange(
    placedIn(shown)
      .filter((r) => (view === "site" ? r.status === "published" : r.status !== "archived"))
      .map((rec) => ({
        rec,
        id: rec.id,
        slug: rec.slug,
        career: career.has(rec.kind),
        date: rec.date,
        parent: rec.parent_id,
        branch: rec.branch_id,
      })),
    graphBranches(shown.branches),
  ).map((p) => ({ ...p, rec: p.rec.rec }));

  const tryStep = (step: Step) => problem(stepped(graph, step, branchOn));
  function take(step: Step) {
    const next = stepped(graph, step, branchOn);
    const wrong = problem(next);
    if (wrong) {
      toast.error(wrong);
      return;
    }
    change(next);
    // A branch it just started needs a name.
    const started = next.branches.find((b) => !graph.branches.some((old) => old.id === b.id));
    if (started) setPicked({ sort: "branch", id: started.id });
  }

  const record = picked?.sort === "record" ? records.find((r) => r.id === picked.id) : undefined;
  const careerLine = placedIn(graph).filter(
    (r) => career.has(r.kind) && !r.parent_id && !r.branch_id && r.status !== "archived",
  );
  /** What something can have led to, on each line: what came after it, and after all on its branch. */
  const after = (id: string): Later[] => {
    const on = branchOn.get(id);
    const along = records.filter((r) => r.id === id || (on && branchOn.get(r.id) === on));
    const later = (those: GraphRecord[]) =>
      those
        .filter((r) => r.status !== "archived" && along.every((own) => startsAfter(r, own)))
        .filter((r) => tryStep({ does: "lead", id, into: r.id }) === null)
        .sort(newestFirst);
    return [
      { line: "On the career line", records: later(careerLine) },
      ...graph.branches
        .filter((b) => b.id !== on)
        .map((b) => ({
          line: `On “${b.name}”`,
          records: later(placedIn(graph).filter((r) => r.branch_id === b.id)),
        })),
    ].filter((group) => group.records.length > 0);
  };
  const branch = picked?.sort === "branch" ? graph.branches.find((b) => b.id === picked.id) : undefined;
  const colored = withColors(drawnBranches(placed, graphBranches(shown.branches)));

  return (
    <EditorPage
      label="Experience graph"
      header={
        <EditorHeader
          backHref="/admin/experience"
          backLabel="experience"
          address="graph"
          dirty={dirty}
          savedNote="saved"
          viewHref="/experience"
          onSave={save}
          saving={pending}
        />
      }
    >
      {/* Not a grid on a phone: the panel could only stick within its own row of it. */}
      <div className="flex flex-auto flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 flex-auto bg-background">
          <div className="sticky top-0 z-20 flex h-12 items-center gap-2 border-b border-border/70 bg-background/90 px-4 backdrop-blur-md sm:px-6">
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: "all", label: "Everything" },
                { value: "site", label: "On the site" },
              ]}
            />
            <span className="flex-1" />
            {dirty ? (
              <Button
                variant={before ? "secondary" : "ghost"}
                size="sm"
                aria-pressed={before}
                onClick={() => setBefore(!before)}
              >
                Before
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Undo"
              disabled={history.at === 0}
              onClick={() => step(-1)}
            >
              <Undo2 />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Redo"
              disabled={history.at === history.steps.length - 1}
              onClick={() => step(1)}
            >
              <Redo2 />
            </Button>
          </div>
          {/* The panel says how on a laptop. */}
          <p className="px-4 pt-4 text-xs text-muted-foreground sm:px-6 lg:hidden">
            Drag a dot, and the rows it can go to light up. Or tap a row.
          </p>
          <Canvas
            rows={placed}
            colored={colored}
            kinds={kinds}
            still={before}
            picked={picked}
            onPick={setPicked}
            onStep={take}
            tryStep={tryStep}
          />
        </div>

        <aside
          aria-label="Connections"
          className={cn(
            "border-border/70 bg-background px-4 sm:px-6 lg:border-l",
            // On a phone the panel holds what is picked, over the graph's foot.
            "max-lg:sticky max-lg:bottom-0 max-lg:z-20 max-lg:max-h-[46dvh] max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:border-t max-lg:shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.4)]",
            !record && !branch && !dirty && "max-lg:hidden",
          )}
        >
          <div className="lg:sticky lg:top-0">
            {record ? (
              <RecordPanel
                record={{ ...record, ...graph.places[record.id] }}
                kinds={kinds}
                jobs={careerLine}
                parent={records.find((r) => r.id === graph.places[record.id].parent_id)}
                branches={graph.branches}
                on={graph.branches.find((b) => b.id === branchOn.get(record.id))}
                after={after(record.id)}
                breaksOff={
                  tryStep({ does: "move", id: record.id, to: { sort: "new", off: branchOn.get(record.id) } }) === null
                }
                onStep={take}
                onClose={() => setPicked(null)}
              />
            ) : branch ? (
              <BranchPanel
                key={branch.id}
                branch={branch}
                records={placedIn(graph)}
                after={after(records.find((r) => graph.places[r.id].branch_id === branch.id)!.id)}
                others={graph.branches.filter(
                  (b) =>
                    b.id === branch.split_from ||
                    (b.id !== branch.id && tryStep({ does: "split", id: branch.id, from: b.id }) === null),
                )}
                free={placedIn(graph)
                  .filter(
                    (r) =>
                      !r.parent_id &&
                      r.branch_id !== branch.id &&
                      !career.has(r.kind) &&
                      r.status !== "archived" &&
                      tryStep({ does: "move", id: r.id, to: { sort: "on", id: branch.id } }) === null,
                  )
                  .sort(newestFirst)}
                onRename={(name) => {
                  const next = {
                    ...graph,
                    branches: graph.branches.map((b) => (b.id === branch.id ? { ...b, name } : b)),
                  };
                  // One step for the whole name, however many letters it takes.
                  const last = history.steps[history.at - 1];
                  const typing =
                    last?.branches.find((b) => b.id === branch.id)?.name !== branch.name &&
                    last !== undefined &&
                    last.places === graph.places;
                  if (typing) amend(next);
                  else change(next);
                }}
                onStep={take}
                onRemove={() => {
                  change(removed(graph, branch));
                  setPicked(null);
                }}
                onClose={() => setPicked(null)}
              />
            ) : (
              <div className="max-lg:hidden">
                <DetailSection title="How to change it">
                  <ul className="grid gap-2 text-sm text-muted-foreground">
                    <li>Drag a dot, and every row it can go to lights up.</li>
                    <li>On a later job, it led there and its line merges back in. On an earlier one, it was built there.</li>
                    <li>Drag a branch by its name to say what it led to, or which branch it broke off from.</li>
                    <li>Or pick a row and change it here. Dates decide the order.</li>
                  </ul>
                </DetailSection>
                <DetailSection title="Lines">
                  <div className="grid gap-2.5 text-sm">
                    {LANE_NAMES.map((name, lane) => (
                      <span key={name} className="flex items-baseline gap-2.5">
                        <span
                          aria-hidden
                          className="size-2.5 rounded-full"
                          style={{ background: LANE_COLOR[lane as 0 | 1 | 2] }}
                        />
                        {name}
                      </span>
                    ))}
                    {colored.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setPicked({ sort: "branch", id: b.id })}
                        className="flex items-baseline gap-2.5 text-left hover:text-brand"
                      >
                        <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: b.color }} />
                        <span className="min-w-0 wrap-break-word">{b.name}</span>
                      </button>
                    ))}
                  </div>
                </DetailSection>
              </div>
            )}

            {dirty ? (
              <div className={cn((record || branch) && "max-lg:hidden")}>
                <DetailSection
                  title={changes.length === 1 ? "1 change" : `${changes.length} changes`}
                  note="not saved yet"
                >
                  <ul className="grid gap-1.5 text-sm text-muted-foreground">
                    {changes.map((text) => (
                      <li key={text}>{text}</li>
                    ))}
                  </ul>
                </DetailSection>
              </div>
            ) : null}
          </div>
        </aside>
      </div>
    </EditorPage>
  );
}

/* -------------------------------- places -------------------------------- */

/** Where a record can go: under a job, on a branch, on a new one (`off` another), or on its own. */
type Place =
  | { sort: "under" | "on"; id: string }
  | { sort: "new"; off?: string | null }
  | { sort: "own" };

/** Everything that can be done to the graph but naming a branch and removing one. */
type Step =
  | { does: "move"; id: string; to: Place }
  /** Says what a record led to: its branch merges there, or a new one it starts. */
  | { does: "lead"; id: string; into: string | null }
  /** The same of a branch. */
  | { does: "merge"; id: string; into: string | null }
  /** Says which branch one broke off from. Null: the career line. */
  | { does: "split"; id: string; from: string | null };

/** Things something can have led to, by the line they are on. */
type Later = { line: string; records: GraphRecord[] };

const samePlace = (a: Graph["places"][string], b: Graph["places"][string]) =>
  a.parent_id === b.parent_id && a.branch_id === b.branch_id;

const isUnnamed = (name: string) => /^(new branch( \d+)?)?$/.test(name.trim());

/** Whether a job started after something was done, so that it can be what it led to. */
const startsAfter = (job: GraphRecord, r: GraphRecord) => sortKey(r.date) < sortKey(job.date);

const newestFirst = (a: GraphRecord, b: GraphRecord) => sortKey(b.date).localeCompare(sortKey(a.date));

function newBranch(branches: ExperienceBranch[], split_from: string | null): ExperienceBranch {
  const taken = new Set(branches.map((b) => b.name.toLowerCase()));
  let name = "new branch";
  for (let n = 2; taken.has(name); n++) name = `new branch ${n}`;
  return { id: crypto.randomUUID(), name, split_from, merged_into: null };
}

/** The graph after a step. `on` is the branch each record is on. */
function stepped(graph: Graph, step: Step, on: ReturnType<typeof branchesOf>): Graph {
  const having = (id: string, change: Partial<ExperienceBranch>) => ({
    ...graph,
    branches: graph.branches.map((b) => (b.id === id ? { ...b, ...change } : b)),
  });
  if (step.does === "merge") return having(step.id, { merged_into: step.into });
  if (step.does === "split") return having(step.id, { split_from: step.from });
  const along = on.get(step.id);
  if (step.does === "lead" && along) return having(along, { merged_into: step.into });

  const to: Place = step.does === "move" ? step.to : { sort: "new" };
  const started = to.sort === "new" ? newBranch(graph.branches, to.off ?? null) : null;
  const places = {
    ...graph.places,
    [step.id]: {
      parent_id: to.sort === "under" ? to.id : null,
      branch_id: started?.id ?? (to.sort === "on" ? to.id : null),
    },
  };
  const used = new Set(Object.values(places).map((p) => p.branch_id));
  return {
    places,
    branches: [
      // A branch goes with its last record, and leaves what broke off from it on the career line.
      ...graph.branches
        .filter((b) => used.has(b.id))
        .map((b) => (b.split_from && !used.has(b.split_from) ? { ...b, split_from: null } : b)),
      ...(started ? [{ ...started, merged_into: step.does === "lead" ? step.into : null }] : []),
    ],
  };
}

/** The graph without a branch. Its records stay, on their own, and what led to one of them led to what it led to. */
function removed(graph: Graph, branch: ExperienceBranch): Graph {
  const its = (id: string | null) => id !== null && graph.places[id]?.branch_id === branch.id;
  return {
    places: Object.fromEntries(
      Object.entries(graph.places).map(([id, place]) => [id, its(id) ? { ...place, branch_id: null } : place]),
    ),
    branches: graph.branches
      .filter((b) => b.id !== branch.id)
      .map((b) => ({
        ...b,
        split_from: b.split_from === branch.id ? null : b.split_from,
        merged_into: its(b.merged_into) ? branch.merged_into : b.merged_into,
      })),
  };
}

/** What Save would change, in words. */
function changesOf(from: Graph, to: Graph, records: GraphRecord[]): string[] {
  const title = (id: string) => records.find((r) => r.id === id)?.title ?? "a record";
  const name = (id: string) => to.branches.find((b) => b.id === id)?.name ?? "a branch";
  return [
    ...to.branches.flatMap((b) => {
      const old = from.branches.find((x) => x.id === b.id);
      return [
        ...(old && old.name !== b.name ? [`“${old.name}” is now called “${b.name}”`] : []),
        ...((old?.split_from ?? null) !== b.split_from
          ? [`“${b.name}” breaks off from ${b.split_from ? `“${name(b.split_from)}”` : "the career line"}`]
          : []),
        ...((old?.merged_into ?? null) !== b.merged_into
          ? [
              b.merged_into
                ? `“${b.name}” merges into ${title(b.merged_into)}`
                : `“${b.name}” no longer merges`,
            ]
          : []),
      ];
    }),
    ...from.branches
      .filter((b) => !to.branches.some((x) => x.id === b.id))
      .map((b) => `“${b.name}” is gone`),
    ...records.flatMap(({ id }) => {
      const at = to.places[id];
      if (samePlace(from.places[id], at)) return [];
      return [
        `${title(id)}: ${
          at.parent_id ? `under ${title(at.parent_id)}` : at.branch_id ? `on “${name(at.branch_id)}”` : "on its own"
        }`,
      ];
    }),
  ];
}

/* -------------------------------- canvas -------------------------------- */

type Row = Placed<GraphRecord>;
type Point = { x: number; y: number };
type Drag = {
  sort: "record" | "branch";
  id: string;
  from: Point;
  to: Point;
  width: number;
  /** Under a finger, which hides what is below it. */
  touch: boolean;
};
/** What letting go somewhere does, or why it can't. */
type Drop = {
  /** The row that stands for the place: a job, or one of a branch's records. */
  over?: string;
  /** In a word or two, on that row while something is dragged. */
  label?: string;
  says: string;
  does?: () => void;
  wrong?: boolean;
};
/** How far from a place, in rows, letting go still counts. */
const REACH = 1.6;

/**
 * Moves every point to its new place over a moment, so a change can be
 * followed. Points that are new start where they belong.
 */
function useMorph(target: Map<string, Point>) {
  const [now, setNow] = React.useState(target);
  const current = React.useRef(target);
  const key = JSON.stringify([...target]);
  React.useEffect(() => {
    const from = current.current;
    const show = (next: Map<string, Point>) => {
      current.current = next;
      setNow(next);
    };
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let begun: number | null = null;
    const tick = (time: number) => {
      begun ??= time;
      const t = calm ? 1 : Math.min(1, (time - begun) / MORPH_MS);
      const eased = 1 - (1 - t) ** 3;
      show(
        new Map(
          [...target].map(([id, to]) => {
            const was = from.get(id) ?? to;
            return [id, { x: was.x + (to.x - was.x) * eased, y: was.y + (to.y - was.y) * eased }];
          }),
        ),
      );
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // The map is new on every render; its contents are what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return now;
}

/** One line of the graph: the records it stops at, and the bends at its ends. */
type Line = {
  key: string;
  color: string;
  x: number;
  stops: string[];
  /** What it merges into. */
  merge: string | null;
  /** The record above its newest that breaks off from it, up to which it carries on. */
  upTo: string | null;
  /** The next record on the branch it breaks off from. Null: the career line. */
  foot: string | null;
};

function linesOf(rows: Row[], color: (row: Row) => string, x: (column: number) => number): Line[] {
  const lines: Line[] = [];
  let run: Row[] = [];
  for (const row of rows) {
    if (row.lane !== 1 && row.lane !== 2) continue;
    run.push(row);
    if (!row.fork) continue;
    lines.push({
      key: `${row.lane} ${row.rec.id}`,
      color: color(row),
      x: x(row.column),
      stops: run.map((r) => r.rec.id),
      merge: null,
      upTo: null,
      foot: null,
    });
    run = [];
  }
  for (const id of new Set(rows.flatMap((r) => (r.branch ? [r.branch] : [])))) {
    const on = rows.filter((r) => r.branch === id);
    const above = rows.slice(0, rows.indexOf(on[0]));
    const base = on.at(-1)!.base?.branch;
    lines.push({
      key: id,
      color: color(on[0]),
      x: x(on[0].column),
      stops: on.map((r) => r.rec.id),
      merge: above.find((r) => r.merges.some((l) => l.branch === id))?.rec.id ?? null,
      upTo: above.find((r) => r.base?.branch === id)?.rec.id ?? null,
      foot: rows.find((r, i) => r.branch === base && i > rows.indexOf(on.at(-1)!))?.rec.id ?? null,
    });
  }
  return lines;
}

function pathOf({ x, stops, merge, upTo, foot }: Line, at: Map<string, Point>, home: number) {
  const bend = (from: Point, to: number) =>
    `C${from.x} ${from.y + 16} ${to} ${from.y + 12} ${to} ${from.y + ROW / 2}`;
  const points = stops.map((id) => at.get(id)!);
  const last = points.at(-1)!;
  const into = merge ? at.get(merge)! : null;
  const start = into
    ? `M${into.x} ${into.y}${bend(into, x)}`
    : `M${points[0].x} ${upTo ? at.get(upTo)!.y + ROW / 2 : points[0].y}`;
  return `${start}${points.map((p) => `L${p.x} ${p.y}`).join("")}${bend(last, foot ? at.get(foot)!.x : home)}`;
}

/** The line being drawn: to the pointer, or to the place it has caught, and what letting go would do. */
function DragLayer({
  drag,
  drop,
  end,
  hint,
}: {
  drag: Drag;
  drop: Drop | null;
  end: Point | null;
  /** For where letting go does nothing. */
  hint: string;
}) {
  const { from, to, width, touch } = drag;
  const color = drop?.wrong ? "var(--destructive)" : end ? "var(--brand)" : "var(--foreground)";
  const bow = 28;
  const wide = Math.min(256, width - 16);
  return (
    <>
      <svg aria-hidden className="pointer-events-none absolute inset-0 z-[3] size-full overflow-visible" fill="none">
        <path
          d={
            end
              ? `M${from.x} ${from.y}C${from.x + bow} ${from.y} ${end.x + bow} ${end.y} ${end.x} ${end.y}`
              : `M${from.x} ${from.y}L${to.x} ${to.y}`
          }
          stroke={color}
          strokeWidth="2"
          strokeDasharray="4 4"
        />
        {end ? null : <circle cx={to.x} cy={to.y} r="5" fill={color} />}
      </svg>
      <p
        role="status"
        className={cn(
          "pointer-events-none absolute z-[4] w-max rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md",
          drop?.wrong && "text-destructive",
          touch && "-translate-y-full",
        )}
        style={{
          maxWidth: wide,
          left: Math.max(0, Math.min(to.x + 16, width - wide)),
          top: touch ? to.y - 28 : to.y + 14,
        }}
      >
        {drop?.says ?? hint}
      </p>
    </>
  );
}

function Canvas({
  rows,
  colored,
  kinds,
  still,
  picked,
  onPick,
  onStep,
  tryStep,
}: {
  rows: Row[];
  colored: ReturnType<typeof withColors>;
  kinds: Kind[];
  /** Showing how it was: nothing can be dragged. */
  still: boolean;
  picked: Picked;
  onPick: (picked: Picked) => void;
  onStep: (step: Step) => void;
  /** What would be wrong with a step, in words, or null. */
  tryStep: (step: Step) => string | null;
}) {
  const box = React.useRef<HTMLDivElement>(null);
  const pickedKey = picked ? `${picked.sort} ${picked.id}` : "";
  // The panel may open over the row it is about.
  React.useEffect(() => {
    if (pickedKey) box.current?.querySelector("[data-lit]")?.scrollIntoView({ block: "nearest" });
  }, [pickedKey]);
  const [drag, setDrag] = React.useState<Drag | null>(null);
  const colors = colorsOf(colored);
  const rail = railOf(columnsOf(rows));
  const target = new Map(
    rows.map((row, i) => [row.rec.id, { x: rail.x(row.column), y: i * ROW + ROW / 2 }]),
  );
  const morphed = useMorph(target);
  // The first render after a change still has the old points.
  const at = new Map([...target].map(([id, to]) => [id, morphed.get(id) ?? to]));
  const height = rows.length * ROW;
  const home = rail.x(0);
  const last = rows.at(-1);
  const kindNames = new Map(kinds.map((k) => [k.slug, k.name.toLowerCase()]));
  const branchNames = new Map(colored.map((b) => [b.id, b.name]));
  const careerKinds = new Set(kinds.filter((k) => k.career).map((k) => k.slug));

  /** What letting go on a row would do. */
  function dropOn(d: Drag, row: Row): Drop | null {
    const place = (over: Row, label: string, says: string, step: Step): Drop => {
      const wrong = tryStep(step);
      return wrong
        ? { over: over.rec.id, says: wrong, wrong: true }
        : { over: over.rec.id, label, says, does: () => onStep(step) };
    };
    const own = d.sort === "record" ? rows.find((r) => r.rec.id === d.id)! : null;
    if (row === own) return null;
    /** The branch that is dragged, or that the dragged record is on, and what is on it. */
    const line = own ? own.branch : d.id;
    const along = line ? rows.filter((r) => r.branch === line) : [own!];
    const comesAfter = (r: Row) => along.every((a) => startsAfter(r.rec, a.rec));
    const below = rows.slice(rows.indexOf(own ?? along.at(-1)!) + 1);
    // What sits under something stands for it.
    let to = row;
    while (to.rec.parent_id) to = rows.find((r) => r.rec.id === to.rec.parent_id)!;

    /** Its line merges into something that came later. */
    const merge = (): Drop =>
      to.merges.some((l) => l.branch === line)
        ? { says: "already merges here" }
        : place(
            to,
            "merge here",
            `${own && line ? `“${branchNames.get(line)}” ` : ""}led to ${to.rec.title}`,
            own ? { does: "lead", id: d.id, into: to.rec.id } : { does: "merge", id: d.id, into: to.rec.id },
          );

    if (!own) {
      if (to.lane === 2 || to.branch === line) return null;
      if (comesAfter(to)) return merge();
      if (!below.includes(to)) return to.lane === 0 ? merge() : null;
      // From before all of it, so it can be what it broke off from.
      const from = to.branch;
      const name = from ? `“${branchNames.get(from)}”` : "the career line";
      if ((along.at(-1)!.base?.branch ?? null) === from) return { says: `already breaks off from ${name}` };
      const over = below.find((r) => (from ? r.branch === from : r.lane === 0))!;
      return place(over, "break off here", `breaks off from ${name}`, { does: "split", id: d.id, from });
    }

    // Nothing is built at a job that hadn't started, so it must have led there.
    if (to.lane === 0 && startsAfter(to.rec, own.rec)) {
      return own.lane === 0 ? { says: `${own.rec.title} started first` } : merge();
    }
    const isJob = careerKinds.has(own.rec.kind);
    if (row.lane === 3) {
      const branch = row.branch!;
      const name = `“${branchNames.get(branch)}”`;
      if (branch === line) {
        const next = below.find((r) => r.branch === line && r.rec.parent_id !== d.id);
        if (!next || !below.includes(row)) return { says: "already here" };
        const off: Step = { does: "move", id: d.id, to: { sort: "new", off: line } };
        return place(next, "break off here", `on a new branch off ${name}`, off);
      }
      if (line && comesAfter(to)) return merge();
      const over = rows.find((r) => r.branch === branch && !(line && comesAfter(r)))!;
      return place(over, "join", `on ${name}`, { does: "move", id: d.id, to: { sort: "on", id: branch } });
    }
    if (row.lane === 2) {
      // A job in nobody's time but its own would be on the career line.
      if (isJob) return null;
      if (own.lane === 2) return { says: "already here" };
      const over = rows[rows.findLastIndex((r, n) => n <= rows.indexOf(row) && r.lane === 2 && !r.up)];
      return place(over, "own time", "in my own time", { does: "move", id: d.id, to: { sort: "own" } });
    }
    const under = row.lane === 0 ? row : rows.find((r) => r.rec.id === row.rec.parent_id)!;
    if (own.rec.parent_id === under.rec.id || under === own) return { says: "already here" };
    return place(
      under,
      isJob ? "during this" : "built here",
      `${isJob ? "" : "built "}during ${under.rec.title}`,
      { does: "move", id: d.id, to: { sort: "under", id: under.rec.id } },
    );
  }

  /** Every place something could go, by the row that stands for it, to light up while it is dragged. */
  function placesFor(d: Drag): Map<string, Drop> {
    const places = new Map<string, Drop>();
    for (const row of rows) {
      const drop = dropOn(d, row);
      if (drop?.does && !places.has(drop.over!)) places.set(drop.over!, drop);
    }
    return places;
  }

  /** What letting go here would do: on the row underneath, or else at the nearest place within reach. */
  function dropAt(d: Drag): Drop | null {
    const row = d.to.y >= 0 ? rows[Math.floor(d.to.y / ROW)] : undefined;
    const here = row ? dropOn(d, row) : null;
    // Still beside where it was: not a move yet.
    if (here || Math.abs(d.to.y - d.from.y) < ROW / 2) return here;
    const [nearest] = [...placesFor(d)]
      .map(([id, drop]) => ({ drop, far: Math.abs(target.get(id)!.y - d.to.y) }))
      .filter(({ far }) => far <= REACH * ROW)
      .sort((a, b) => a.far - b.far);
    return nearest?.drop ?? null;
  }
  const places = drag ? placesFor(drag) : null;
  const drop = drag ? dropAt(drag) : null;

  const pointIn = (e: { clientX: number; clientY: number }): Point => {
    const { left, top } = box.current!.getBoundingClientRect();
    return { x: e.clientX - left, y: e.clientY - top };
  };
  /** Dragging, for whatever holds on to a record or a branch. A press that doesn't move is a click. */
  const handle = (sort: Drag["sort"], id: string, from: Point) =>
    still
      ? {}
      : {
          onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
            if (e.button !== 0) return;
            const el = e.currentTarget;
            const began = pointIn(e);
            let moving = false;
            el.setPointerCapture(e.pointerId);
            const scroller = el.closest(".overflow-y-auto");
            let last: PointerEvent | null = null;
            let frame = 0;
            const show = (event: PointerEvent) => {
              const { left, top, width } = box.current!.getBoundingClientRect();
              const to = { x: event.clientX - left, y: event.clientY - top };
              setDrag({ sort, id, from, to, width, touch: event.pointerType !== "mouse" });
            };
            // Held near an edge, the graph keeps scrolling: a job can be a long way up.
            const roll = () => {
              if (scroller && last) {
                const edge = scroller.getBoundingClientRect();
                const by = last.clientY < edge.top + 72 ? -8 : last.clientY > edge.bottom - 56 ? 8 : 0;
                const was = scroller.scrollTop;
                if (by) scroller.scrollTop += by;
                if (scroller.scrollTop !== was) show(last);
              }
              frame = requestAnimationFrame(roll);
            };
            const onMovePointer = (event: PointerEvent) => {
              const to = pointIn(event);
              if (!moving && Math.hypot(to.x - began.x, to.y - began.y) <= 6) return;
              if (!moving) frame = requestAnimationFrame(roll);
              moving = true;
              last = event;
              show(event);
            };
            const end = (event: PointerEvent) => {
              cancelAnimationFrame(frame);
              el.removeEventListener("pointermove", onMovePointer);
              el.removeEventListener("pointerup", end);
              el.removeEventListener("pointercancel", end);
              if (moving && event.type === "pointerup") {
                const { left, top, width } = box.current!.getBoundingClientRect();
                const to = { x: event.clientX - left, y: event.clientY - top };
                dropAt({ sort, id, from, to, width, touch: false })?.does?.();
                // The click that follows a drag isn't a click.
                const stop = (click: Event) => (click.preventDefault(), click.stopPropagation());
                el.addEventListener("click", stop, { once: true, capture: true });
                setTimeout(() => el.removeEventListener("click", stop, { capture: true }), 50);
              }
              setDrag(null);
            };
            el.addEventListener("pointermove", onMovePointer);
            el.addEventListener("pointerup", end);
            el.addEventListener("pointercancel", end);
          },
        };

  if (rows.length === 0) {
    return <p className="px-4 py-10 text-sm text-muted-foreground sm:px-6">Nothing is on the site yet.</p>;
  }

  return (
    <div className="px-2 py-4 sm:px-4">
      <div
        ref={box}
        className={cn("relative transition-[height] duration-300", drag && "cursor-grabbing select-none")}
        style={{ height }}
      >
        <svg aria-hidden className="absolute inset-0 size-full overflow-visible" fill="none" strokeWidth="2" pointerEvents="none">
          <path
            d={`M${home} 0V${last?.lane === 0 ? height - ROW / 2 : height}`}
            stroke={LANE_COLOR[0]}
          />
          {linesOf(rows, colors.row, rail.x).map((line) => (
            <path key={line.key} d={pathOf(line, at, home)} stroke={line.color} />
          ))}
        </svg>

        <ul>
          {rows.map((row) => {
            const { rec } = row;
            const { x, y } = at.get(rec.id)!;
            const on = colored.find((b) => b.id === row.branch);
            const tip = on && rows.find((r) => r.branch === on.id) === row;
            const isPicked = picked?.sort === "record" && picked.id === rec.id;
            const lit = isPicked || (picked?.sort === "branch" && picked.id === row.branch);
            const over = drop?.over === rec.id;
            const place = places?.get(rec.id);
            const isDragged = drag?.sort === "record" ? drag.id === rec.id : drag?.id === row.branch;
            return (
              <li
                key={rec.id}
                data-lit={lit ? "" : undefined}
                className="absolute inset-x-0 top-0 scroll-mt-14 max-lg:scroll-mb-[50dvh]"
                style={{ height: ROW, transform: `translateY(${y - ROW / 2}px)` }}
              >
                <button
                  type="button"
                  aria-label={`${rec.title}, ${formatWhen(rec.date)}`}
                  aria-pressed={isPicked}
                  onClick={() => onPick(isPicked ? null : { sort: "record", id: rec.id })}
                  className={cn(
                    "absolute inset-y-0.5 right-0 rounded-md outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring",
                    lit && "bg-muted/60",
                    place && "bg-brand/5 ring-1 ring-brand/40 ring-inset",
                    over && (drop.wrong ? "ring-2 ring-destructive/60 ring-inset" : "bg-brand/15 ring-2 ring-brand ring-inset"),
                  )}
                  style={{ left: rail.width - 6 }}
                />
                {/* Over its row's button, because a branch's name is a button too. */}
                <div
                  className={cn(
                    "pointer-events-none absolute inset-y-0 right-0 z-[1] flex items-center gap-3 px-2 transition-opacity",
                    isDragged ? "opacity-60" : drag && !place && !over && "opacity-35",
                  )}
                  style={{ left: rail.width - 6 }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className={cn("min-w-0 truncate text-sm", row.lane === 0 ? "font-semibold" : "font-medium")}>
                        {rec.title}
                        {rec.organisation ? (
                          <span className="font-normal text-muted-foreground">, {rec.organisation}</span>
                        ) : null}
                      </p>
                      {/* By the graph, which is where the eyes are while something is dragged. */}
                      {place ? (
                        <span
                          className={cn(
                            "-my-0.5 shrink-0 rounded-sm px-1.5 font-mono text-[11px]/5",
                            over ? "bg-brand text-background" : "bg-brand/15 text-brand",
                          )}
                        >
                          {place.label}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex min-w-0 items-center gap-2 font-mono text-[11px] text-muted-foreground">
                      {/* A branch's name keeps some room beside a long one. */}
                      <span className={cn("truncate", (tip || row.merges.length > 0) && "max-w-[45%] shrink-0")}>
                        {kindNames.get(rec.kind) ?? rec.kind}
                      </span>
                      {tip ? (
                        <button
                          type="button"
                          data-branch={on.name}
                          title={still ? undefined : "Drag onto what it led to, or the branch it broke off from"}
                          aria-pressed={picked?.sort === "branch" && picked.id === on.id}
                          onClick={() =>
                            onPick(
                              picked?.sort === "branch" && picked.id === on.id ? null : { sort: "branch", id: on.id },
                            )
                          }
                          {...handle("branch", on.id, { x, y })}
                          className={cn(
                            // Easier to hit than it is tall.
                            "pointer-events-auto relative min-w-0 touch-none rounded-sm outline-none before:absolute before:-inset-x-1 before:-inset-y-1.5 hover:underline focus-visible:ring-2 focus-visible:ring-ring",
                            still ? "" : drag ? "cursor-grabbing" : "cursor-grab",
                          )}
                        >
                          <BranchName branch={on} oneLine />
                        </button>
                      ) : null}
                      {row.merges.map((l) => {
                        const from = colored.find((b) => b.id === l.branch);
                        return from ? <BranchName key={l.branch} branch={from} merged oneLine /> : null;
                      })}
                    </div>
                  </div>
                  {rec.status === "published" ? null : (
                    <StatusBadge status={rec.status} className="shrink-0 max-sm:hidden" />
                  )}
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">{formatWhen(rec.date)}</span>
                </div>
                {/* The dot, with a finger's room around it. */}
                <span
                  aria-hidden
                  data-dot={rec.slug}
                  title={still ? undefined : "Drag onto the job it led to, the job it was built at, or a branch"}
                  onClick={() => onPick(isPicked ? null : { sort: "record", id: rec.id })}
                  {...handle("record", rec.id, { x, y })}
                  className={cn(
                    "absolute inset-y-0 z-[2] grid w-9 -translate-x-1/2 touch-none place-items-center",
                    still ? "" : drag ? "cursor-grabbing" : "cursor-grab",
                  )}
                  style={{ left: x }}
                >
                  <span
                    className={cn(
                      "rounded-full ring-background transition-[scale] duration-150",
                      rail.dot,
                      // It is a handle: under the pointer it shows its ring, as a place to drop does.
                      !still && !drag && "[li:hover_&]:scale-125 [[data-dot]:hover>&]:outline-2 [[data-dot]:hover>&]:outline-offset-2 [[data-dot]:hover>&]:outline-foreground",
                      isPicked && "outline-2 outline-offset-2 outline-foreground",
                      place && "outline-2 outline-offset-2 outline-brand/60",
                      over && !drop.wrong && "scale-125 outline-2 outline-offset-2 outline-brand",
                    )}
                    style={{ background: colors.row(row) }}
                  />
                </span>
              </li>
            );
          })}
        </ul>

        {drag ? (
          <DragLayer
            drag={drag}
            drop={drop}
            end={drop?.does ? at.get(drop.over!)! : null}
            hint={
              places!.size > 0
                ? "Drop it on a lit row"
                : drag.sort === "branch"
                  ? "There is nothing later it could have led to"
                  : "There is nowhere else to put it"
            }
          />
        ) : null}
      </div>
    </div>
  );
}

/* -------------------------------- panels -------------------------------- */

function PanelHead({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3 pt-4 lg:pt-5">
      <div className="min-w-0">{children}</div>
      <Button variant="ghost" size="icon-sm" aria-label="Close" className="-mr-2 shrink-0" onClick={onClose}>
        <X />
      </Button>
    </div>
  );
}

function RecordPanel({
  record,
  kinds,
  jobs,
  parent,
  after,
  branches,
  on: branch,
  breaksOff,
  onStep,
  onClose,
}: {
  record: GraphRecord;
  kinds: Kind[];
  jobs: GraphRecord[];
  /** What it sits under, which need not be a job. */
  parent?: GraphRecord;
  /** What it can have led to. */
  after: Later[];
  branches: ExperienceBranch[];
  /** The branch it is on, by itself or through what it sits under. */
  on?: ExperienceBranch;
  /** Whether it can break off from that one, onto one of its own. */
  breaksOff: boolean;
  onStep: (step: Step) => void;
  onClose: () => void;
}) {
  const kind = kinds.find((k) => k.slug === record.kind);
  const place = record.parent_id ?? record.branch_id ?? "own";
  const under = parent && !jobs.some((job) => job.id === parent.id) ? [parent, ...jobs] : jobs;
  const onCareerLine = kind?.career && place === "own";
  return (
    <div className="pb-5">
      <PanelHead onClose={onClose}>
        <p className="font-medium">{record.title}</p>
        <p className="mt-0.5 font-mono text-xs text-muted-foreground">
          {kind?.name.toLowerCase()} · {kind?.career ? "started" : "finished"} {formatWhen(record.date)}
        </p>
      </PanelHead>
      <div className="mt-4 grid grid-cols-1 gap-4">
        <Field label="Where it sits">
          <Select
            value={place}
            onValueChange={(next) =>
              onStep({
                does: "move",
                id: record.id,
                to:
                  next === "own" || next === "new"
                    ? { sort: next }
                    : next === "off"
                      ? { sort: "new", off: branch!.id }
                      : { sort: branches.some((b) => b.id === next) ? "on" : "under", id: next },
              })
            }
          >
            <SelectTrigger className="w-full" aria-label="Where it sits">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="own">{kind?.career ? "On the career line" : "In my own time"}</SelectItem>
              <SelectGroup>
                <SelectLabel>Under</SelectLabel>
                {under
                  .filter((job) => job.id !== record.id)
                  .map((job) => (
                    <SelectItem key={job.id} value={job.id}>
                      {job.title}
                    </SelectItem>
                  ))}
              </SelectGroup>
              <SelectGroup>
                <SelectLabel>On a branch</SelectLabel>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}
                  </SelectItem>
                ))}
                {branch && breaksOff ? <SelectItem value="off">A new branch off “{branch.name}”</SelectItem> : null}
                <SelectItem value="new">A new branch</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        {onCareerLine ? null : (
          <LedTo
            into={branch?.merged_into ?? null}
            after={after}
            hint={branch ? `All of “${branch.name}” merges there.` : "It starts a branch that merges there."}
            onLead={(into) => onStep({ does: "lead", id: record.id, into })}
          />
        )}
        <Button asChild variant="outline" size="sm" className="justify-self-start">
          <Link href={`/admin/experience/${record.id}`}>
            <SquarePen /> Edit the record
          </Link>
        </Button>
      </div>
    </div>
  );
}

/** What something led to, where its line merges back in. */
function LedTo({
  into,
  after,
  hint,
  onLead,
}: {
  into: string | null;
  after: Later[];
  hint?: string;
  onLead: (into: string | null) => void;
}) {
  return (
    <Field label="Led to">
      {after.length > 0 ? (
        <Select value={into ?? "none"} onValueChange={(next) => onLead(next === "none" ? null : next)}>
          <SelectTrigger className="w-full" aria-label="Led to">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Nothing yet, it just stops</SelectItem>
            {after.map(({ line, records }) => (
              <SelectGroup key={line}>
                <SelectLabel>{line}</SelectLabel>
                {records.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.title}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {hint || after.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {after.length > 0 ? hint : "Nothing yet. No job on the career line has started since."}
        </p>
      ) : null}
    </Field>
  );
}

function BranchPanel({
  branch,
  records,
  after,
  others,
  free,
  onRename,
  onStep,
  onRemove,
  onClose,
}: {
  branch: ExperienceBranch;
  records: GraphRecord[];
  /** What it can have led to. */
  after: Later[];
  /** The branches it can have broken off from. */
  others: ExperienceBranch[];
  /** The records it can still take. */
  free: GraphRecord[];
  onRename: (name: string) => void;
  onStep: (step: Step) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  // A new branch is named next. Not on a phone, where the keyboard would cover the graph.
  const nameBox = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (!isUnnamed(nameBox.current?.value ?? "") || !matchMedia("(pointer: fine)").matches) return;
    // After the menu that made it has given the focus back.
    const timer = setTimeout(() => nameBox.current?.select(), 50);
    return () => clearTimeout(timer);
  }, []);
  const on = records.filter((r) => r.branch_id === branch.id).sort(newestFirst);
  return (
    <div className="pb-5">
      <PanelHead onClose={onClose}>
        <p className="flex items-center gap-2 font-medium">
          <GitMerge aria-hidden className="size-4 text-muted-foreground" /> Branch
        </p>
      </PanelHead>
      <div className="mt-4 grid grid-cols-1 gap-4">
        <Field label="Name">
          <Input
            ref={nameBox}
            value={branch.name}
            maxLength={40}
            onChange={(e) => onRename(e.target.value)}
            onFocus={(e) => (isUnnamed(branch.name) ? e.target.select() : undefined)}
          />
        </Field>
        {others.length > 0 ? (
          <Field label="Broke off from">
            <Select
              value={branch.split_from ?? "career"}
              onValueChange={(next) =>
                onStep({ does: "split", id: branch.id, from: next === "career" ? null : next })
              }
            >
              <SelectTrigger className="w-full" aria-label="Broke off from">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="career">The career line</SelectItem>
                {others.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
        <LedTo
          into={branch.merged_into}
          after={after}
          onLead={(into) => onStep({ does: "merge", id: branch.id, into })}
        />
        <Field label="On it" aside="dates decide the order">
          <div className="grid grid-cols-1 gap-1.5">
            {on.map((r) => (
              <span key={r.id} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{r.title}</span>
                <span className="shrink-0 font-mono text-xs text-muted-foreground">{formatWhen(r.date)}</span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Take ${r.title} off the branch`}
                  onClick={() => onStep({ does: "move", id: r.id, to: { sort: "own" } })}
                >
                  <X />
                </Button>
              </span>
            ))}
            {free.length > 0 ? (
              <Select
                value=""
                onValueChange={(id) => onStep({ does: "move", id, to: { sort: "on", id: branch.id } })}
              >
                <SelectTrigger className="w-full" aria-label="Add a record">
                  <SelectValue placeholder="Add a record" />
                </SelectTrigger>
                <SelectContent>
                  {free.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </div>
        </Field>
        <Button variant="outline" size="sm" className="justify-self-start" onClick={onRemove}>
          Remove the branch
        </Button>
        <p className="-mt-2 text-xs text-muted-foreground">Its records stay, back in your own time.</p>
      </div>
    </div>
  );
}
