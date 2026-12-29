"use client";

import * as React from "react";
import Link from "next/link";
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
 * under, which branch it is on, and the job a branch merges into. It is drawn
 * by the page's own rule, so what moves here is what will move there. Dates
 * decide the order, which is why nothing can be dragged up or down in time.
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
  const problem = (g: Graph) => connectionProblem(placedIn(g), g.branches, kinds);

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

  /** Puts a record somewhere, and drops any branch that leaves empty. */
  function moved(id: string, to: Place): Graph {
    const isNew = to.sort === "new";
    const branch = isNew ? newBranch(graph.branches) : null;
    const places = {
      ...graph.places,
      [id]: {
        parent_id: to.sort === "under" ? to.id : null,
        branch_id: branch?.id ?? (to.sort === "on" ? to.id : null),
      },
    };
    const used = new Set(Object.values(places).map((p) => p.branch_id));
    return {
      places,
      branches: [...graph.branches.filter((b) => used.has(b.id)), ...(branch ? [branch] : [])],
    };
  }
  function move(id: string, to: Place) {
    const next = moved(id, to);
    const wrong = problem(next);
    if (wrong) {
      toast.error(wrong);
      return;
    }
    change(next);
    if (to.sort === "new") setPicked({ sort: "branch", id: next.places[id].branch_id! });
  }
  const merged = (id: string, into: string | null): Graph => ({
    ...graph,
    branches: graph.branches.map((b) => (b.id === id ? { ...b, merged_into: into } : b)),
  });
  function merge(id: string, into: string | null) {
    const next = merged(id, into);
    const wrong = problem(next);
    if (wrong) toast.error(wrong);
    else change(next);
  }

  /** Says which job something led to: its branch merges there, or a new one it starts. */
  function led(id: string, into: string | null): Graph {
    const on = graph.places[id].branch_id;
    if (on) return merged(on, into);
    const next = moved(id, { sort: "new" });
    const started = next.places[id].branch_id;
    return {
      ...next,
      branches: next.branches.map((b) => (b.id === started ? { ...b, merged_into: into } : b)),
    };
  }
  function lead(id: string, into: string | null) {
    const next = led(id, into);
    const wrong = problem(next);
    if (wrong) {
      toast.error(wrong);
      return;
    }
    change(next);
    // A branch it just started needs a name.
    if (!graph.places[id].branch_id) setPicked({ sort: "branch", id: next.places[id].branch_id! });
  }

  const record = picked?.sort === "record" ? records.find((r) => r.id === picked.id) : undefined;
  const careerLine = placedIn(graph).filter(
    (r) => career.has(r.kind) && !r.parent_id && !r.branch_id && r.status !== "archived",
  );
  /** The jobs something can have led to: those that started after it, and after all on its branch. */
  const jobsAfter = (id: string) => {
    const on = graph.places[id].branch_id;
    const along = records.filter((r) => r.id === id || (on && graph.places[r.id].branch_id === on));
    return careerLine
      .filter((job) => along.every((r) => startsAfter(job, r)))
      .sort((a, b) => sortKey(b.date).localeCompare(sortKey(a.date)));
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
            Drag a dot onto the job it led to, or tap a row.
          </p>
          <Canvas
            rows={placed}
            colored={colored}
            kinds={kinds}
            still={before}
            picked={picked}
            onPick={setPicked}
            onMove={move}
            onMerge={merge}
            tryMove={(id, to) => problem(moved(id, to))}
            tryMerge={(id, into) => problem(merged(id, into))}
            onLead={lead}
            tryLead={(id, into) => problem(led(id, into))}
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
                branches={graph.branches}
                after={jobsAfter(record.id)}
                onMove={(to) => move(record.id, to)}
                onLead={(into) => lead(record.id, into)}
                onClose={() => setPicked(null)}
              />
            ) : branch ? (
              <BranchPanel
                key={branch.id}
                branch={branch}
                records={placedIn(graph)}
                after={jobsAfter(records.find((r) => graph.places[r.id].branch_id === branch.id)!.id)}
                career={career}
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
                onMerge={(into) => merge(branch.id, into)}
                onAdd={(id) => move(id, { sort: "on", id: branch.id })}
                onTakeOff={(id) => move(id, { sort: "own" })}
                onRemove={() => {
                  change({
                    places: Object.fromEntries(
                      Object.entries(graph.places).map(([id, place]) => [
                        id,
                        place.branch_id === branch.id ? { ...place, branch_id: null } : place,
                      ]),
                    ),
                    branches: graph.branches.filter((b) => b.id !== branch.id),
                  });
                  setPicked(null);
                }}
                onClose={() => setPicked(null)}
              />
            ) : (
              <div className="max-lg:hidden">
                <DetailSection title="How to change it">
                  <ul className="grid gap-2 text-sm text-muted-foreground">
                    <li>Drag a dot onto a later job to say it led there. Its line merges back in.</li>
                    <li>Drag it onto the job it was built at to put it there, or onto a branch to join it.</li>
                    <li>Or pick a row and change it here. Dates decide the order.</li>
                  </ul>
                </DetailSection>
                <DetailSection title="Lines">
                  <div className="grid gap-2.5 text-sm">
                    {LANE_NAMES.map((name, lane) => (
                      <span key={name} className="flex items-center gap-2.5">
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
                        className="flex items-center gap-2.5 text-left hover:text-brand"
                      >
                        <span aria-hidden className="size-2.5 rounded-full" style={{ background: b.color }} />
                        {b.name}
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

/** Where a record can go: under a job, on a branch, on a new one, or on its own. */
type Place = { sort: "under" | "on"; id: string } | { sort: "new" } | { sort: "own" };

const samePlace = (a: Graph["places"][string], b: Graph["places"][string]) =>
  a.parent_id === b.parent_id && a.branch_id === b.branch_id;

const isUnnamed = (name: string) => /^(new branch( \d+)?)?$/.test(name.trim());

/** Whether a job started after something was done, so that it can be what it led to. */
const startsAfter = (job: GraphRecord, r: GraphRecord) => sortKey(r.date) < sortKey(job.date);

function newBranch(branches: ExperienceBranch[]): ExperienceBranch {
  const taken = new Set(branches.map((b) => b.name.toLowerCase()));
  let name = "new branch";
  for (let n = 2; taken.has(name); n++) name = `new branch ${n}`;
  return { id: crypto.randomUUID(), name, merged_into: null };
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
type Drag = { sort: "record" | "branch"; id: string; from: Point; to: Point; width: number };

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
type Line = { key: string; color: string; stops: string[]; merge: string | null; x: number };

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
      stops: run.map((r) => r.rec.id),
      merge: null,
      x: x(row.column),
    });
    run = [];
  }
  for (const id of new Set(rows.flatMap((r) => (r.branch ? [r.branch] : [])))) {
    const on = rows.filter((r) => r.branch === id);
    lines.push({
      key: id,
      color: color(on[0]),
      stops: on.map((r) => r.rec.id),
      merge: rows.find((r) => r.merges.some((l) => l.branch === id))?.rec.id ?? null,
      x: x(on[0].column),
    });
  }
  return lines;
}

function pathOf({ stops, merge, x }: Line, at: Map<string, Point>, home: number) {
  const points = stops.map((id) => at.get(id)!);
  const job = merge ? at.get(merge) : undefined;
  const last = points.at(-1)!;
  const start = job
    ? `M${home} ${job.y}C${home} ${job.y + 16} ${x} ${job.y + 12} ${x} ${job.y + ROW / 2}`
    : `M${points[0].x} ${points[0].y}`;
  return `${start}${points.map((p) => `L${p.x} ${p.y}`).join("")}C${last.x} ${last.y + 16} ${home} ${last.y + 12} ${home} ${last.y + ROW / 2}`;
}

function Canvas({
  rows,
  colored,
  kinds,
  still,
  picked,
  onPick,
  onMove,
  onMerge,
  onLead,
  tryMove,
  tryMerge,
  tryLead,
}: {
  rows: Row[];
  colored: ReturnType<typeof withColors>;
  kinds: Kind[];
  /** Showing how it was: nothing can be dragged. */
  still: boolean;
  picked: Picked;
  onPick: (picked: Picked) => void;
  onMove: (id: string, to: Place) => void;
  onMerge: (id: string, into: string) => void;
  /** A record led to a job: its branch merges there, or a new one it starts. */
  onLead: (id: string, into: string) => void;
  /** What would be wrong with a move or a merge, in words, or null. */
  tryMove: (id: string, to: Place) => string | null;
  tryMerge: (id: string, into: string) => string | null;
  tryLead: (id: string, into: string) => string | null;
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
  const titles = new Map(rows.map((r) => [r.rec.id, r.rec.title]));
  const branchNames = new Map(colored.map((b) => [b.id, b.name]));

  /** What letting go here would do, or why it can't. */
  function dropAt(d: Drag): { over?: string; does?: () => void; says: string; wrong?: boolean } | null {
    const row = rows[Math.floor(d.to.y / ROW)];
    if (!row || d.to.y < 0) return null;
    const over = row.rec.id;
    if (d.sort === "branch") {
      if (row.lane !== 0) return null;
      const wrong = tryMerge(d.id, over);
      return wrong
        ? { over, says: wrong, wrong: true }
        : { over, says: `led to ${row.rec.title}`, does: () => onMerge(d.id, over) };
    }
    if (over === d.id) return null;
    const own = rows.find((r) => r.rec.id === d.id)!;
    // Nothing is built at a job that hadn't started, so it must have led there.
    if (row.lane === 0 && own.lane !== 0 && startsAfter(row.rec, own.rec)) {
      const wrong = tryLead(d.id, over);
      if (wrong) return { over, says: wrong, wrong: true };
      const on = own.rec.branch_id;
      return {
        over,
        says: `${on ? `“${branchNames.get(on)}” ` : ""}led to ${row.rec.title}`,
        does: () => onLead(d.id, over),
      };
    }
    const to: Place =
      row.lane === 0
        ? { sort: "under", id: over }
        : row.lane === 1
          ? { sort: "under", id: row.rec.parent_id! }
          : row.lane === 3
            ? { sort: "on", id: row.branch! }
            : { sort: "own" };
    const from = own.rec;
    const same =
      to.sort === "under"
        ? from.parent_id === to.id
        : to.sort === "on"
          ? from.branch_id === to.id
          : !from.parent_id && !from.branch_id;
    // Its own branch, or what sits under it: nothing would change.
    if (same || (to.sort === "under" && to.id === d.id)) return { says: "already here" };
    const wrong = tryMove(d.id, to);
    if (wrong) return { over, says: wrong, wrong: true };
    const says =
      to.sort === "under"
        ? `under ${titles.get(to.id)}`
        : to.sort === "on"
          ? `on ${branchNames.get(to.id)}`
          : "in my own time";
    return { over, says, does: () => onMove(d.id, to) };
  }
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
              setDrag({ sort, id, from, to: { x: event.clientX - left, y: event.clientY - top }, width });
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
                dropAt({ sort, id, from, to, width })?.does?.();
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
            return (
              <li
                key={rec.id}
                data-lit={lit ? "" : undefined}
                className="absolute inset-x-0 top-0 scroll-mt-14 max-lg:scroll-mb-[50dvh]"
                style={{ height: ROW, transform: `translateY(${y - ROW / 2}px)` }}
              >
                <button
                  type="button"
                  aria-pressed={isPicked}
                  onClick={() => onPick(isPicked ? null : { sort: "record", id: rec.id })}
                  className={cn(
                    "absolute inset-y-0.5 right-0 flex items-center gap-3 rounded-md px-2 text-left outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring",
                    lit && "bg-muted/60",
                    over && (drop.wrong ? "ring-2 ring-destructive/60" : "bg-brand/10 ring-2 ring-brand"),
                    drag?.id === rec.id && "opacity-50",
                  )}
                  style={{ left: rail.width - 6 }}
                >
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-sm", row.lane === 0 ? "font-semibold" : "font-medium")}>
                      {rec.title}
                      {rec.organisation ? (
                        <span className="font-normal text-muted-foreground">, {rec.organisation}</span>
                      ) : null}
                    </span>
                    <span className="flex min-w-0 items-center gap-2 font-mono text-[11px] text-muted-foreground">
                      <span className="shrink-0">{kindNames.get(rec.kind) ?? rec.kind}</span>
                      {/* Holds the room its handle, below, is drawn over. */}
                      {tip ? <span className="invisible min-w-0"><BranchName branch={on} oneLine /></span> : null}
                      {row.merges.map((l) => {
                        const from = colored.find((b) => b.id === l.branch);
                        return from ? <BranchName key={l.branch} branch={from} merged oneLine /> : null;
                      })}
                    </span>
                  </span>
                  {rec.status === "published" ? null : (
                    <StatusBadge status={rec.status} className="shrink-0 max-sm:hidden" />
                  )}
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">{formatWhen(rec.date)}</span>
                </button>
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
                      "size-3 rounded-full ring-4 ring-background transition-[scale] duration-150 [li:hover_&]:scale-125",
                      isPicked && "outline-2 outline-offset-2 outline-foreground",
                    )}
                    style={{ background: colors.row(row) }}
                  />
                </span>
                {tip ? (
                  <button
                    type="button"
                    data-branch={on.name}
                    title={still ? undefined : "Drag onto the job it led to"}
                    aria-pressed={picked?.sort === "branch" && picked.id === on.id}
                    onClick={() =>
                      onPick(picked?.sort === "branch" && picked.id === on.id ? null : { sort: "branch", id: on.id })
                    }
                    {...handle("branch", on.id, { x, y })}
                    className={cn(
                      "absolute bottom-0.5 z-[2] max-w-[55%] touch-none rounded-sm py-1 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
                      still ? "" : drag ? "cursor-grabbing" : "cursor-grab",
                    )}
                    style={{
                      left: `calc(${rail.width + 10}px + ${(kindNames.get(rec.kind) ?? rec.kind).length} * 6.6px)`,
                    }}
                  >
                    <BranchName branch={on} oneLine />
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>

        {drag ? (
          <>
            <svg aria-hidden className="pointer-events-none absolute inset-0 z-[3] size-full overflow-visible" fill="none">
              <path
                d={`M${drag.from.x} ${drag.from.y}L${drag.to.x} ${drag.to.y}`}
                stroke={drop?.wrong ? "var(--destructive)" : "var(--foreground)"}
                strokeWidth="2"
                strokeDasharray="4 4"
              />
              <circle cx={drag.to.x} cy={drag.to.y} r="6" fill={drop?.wrong ? "var(--destructive)" : "var(--foreground)"} />
            </svg>
            <p
              role="status"
              className={cn(
                "pointer-events-none absolute z-[4] max-w-64 rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md",
                drop?.wrong && "text-destructive",
              )}
              style={{ left: Math.min(drag.to.x + 16, drag.width - 200), top: drag.to.y + 14 }}
            >
              {drop?.says ??
                (drag.sort === "branch" ? "Drop it on the job it led to" : "Drop it on a job or a branch")}
            </p>
          </>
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
  after,
  branches,
  onMove,
  onLead,
  onClose,
}: {
  record: GraphRecord;
  kinds: Kind[];
  jobs: GraphRecord[];
  /** The jobs it can have led to. */
  after: GraphRecord[];
  branches: ExperienceBranch[];
  onMove: (to: Place) => void;
  onLead: (into: string | null) => void;
  onClose: () => void;
}) {
  const kind = kinds.find((k) => k.slug === record.kind);
  const place = record.parent_id ?? record.branch_id ?? "own";
  const branch = branches.find((b) => b.id === record.branch_id);
  const onCareerLine = kind?.career && place === "own";
  return (
    <div className="pb-5">
      <PanelHead onClose={onClose}>
        <p className="font-medium">{record.title}</p>
        <p className="mt-0.5 font-mono text-xs text-muted-foreground">
          {kind?.name.toLowerCase()} · {kind?.career ? "started" : "finished"} {formatWhen(record.date)}
        </p>
      </PanelHead>
      <div className="mt-4 grid gap-4">
        <Field label="Where it sits">
          <Select
            value={place}
            onValueChange={(next) =>
              onMove(
                next === "own" || next === "new"
                  ? { sort: next }
                  : { sort: branches.some((b) => b.id === next) ? "on" : "under", id: next },
              )
            }
          >
            <SelectTrigger className="w-full" aria-label="Where it sits">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="own">{kind?.career ? "On the career line" : "In my own time"}</SelectItem>
              <SelectGroup>
                <SelectLabel>Under</SelectLabel>
                {jobs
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
                <SelectItem value="new">A new branch</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        {onCareerLine ? null : (
          <LedTo
            into={branch?.merged_into ?? null}
            jobs={after}
            hint={branch ? `All of “${branch.name}” merges there.` : "It starts a branch that merges there."}
            onLead={onLead}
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

/** The job something led to, where its line merges back into the career line. */
function LedTo({
  into,
  jobs,
  hint,
  onLead,
}: {
  into: string | null;
  jobs: GraphRecord[];
  hint?: string;
  onLead: (into: string | null) => void;
}) {
  return (
    <Field label="Led to">
      {jobs.length > 0 ? (
        <Select value={into ?? "none"} onValueChange={(next) => onLead(next === "none" ? null : next)}>
          <SelectTrigger className="w-full" aria-label="Led to">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Nothing yet, it just stops</SelectItem>
            {jobs.map((job) => (
              <SelectItem key={job.id} value={job.id}>
                {job.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {hint || jobs.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {jobs.length > 0 ? hint : "Nothing yet. No job on the career line has started since."}
        </p>
      ) : null}
    </Field>
  );
}

function BranchPanel({
  branch,
  records,
  after,
  career,
  onRename,
  onMerge,
  onAdd,
  onTakeOff,
  onRemove,
  onClose,
}: {
  branch: ExperienceBranch;
  records: GraphRecord[];
  /** The jobs it can have led to. */
  after: GraphRecord[];
  career: Set<string>;
  onRename: (name: string) => void;
  onMerge: (into: string | null) => void;
  onAdd: (id: string) => void;
  onTakeOff: (id: string) => void;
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
  const byDate = (a: GraphRecord, b: GraphRecord) => sortKey(b.date).localeCompare(sortKey(a.date));
  const on = records.filter((r) => r.branch_id === branch.id).sort(byDate);
  const free = records
    .filter((r) => !r.parent_id && r.branch_id !== branch.id && !career.has(r.kind) && r.status !== "archived")
    .sort(byDate);
  return (
    <div className="pb-5">
      <PanelHead onClose={onClose}>
        <p className="flex items-center gap-2 font-medium">
          <GitMerge aria-hidden className="size-4 text-muted-foreground" /> Branch
        </p>
      </PanelHead>
      <div className="mt-4 grid gap-4">
        <Field label="Name">
          <Input
            ref={nameBox}
            value={branch.name}
            maxLength={40}
            onChange={(e) => onRename(e.target.value)}
            onFocus={(e) => (isUnnamed(branch.name) ? e.target.select() : undefined)}
          />
        </Field>
        <LedTo into={branch.merged_into} jobs={after} onLead={onMerge} />
        <Field label="On it" aside="dates decide the order">
          <div className="grid gap-1.5">
            {on.map((r) => (
              <span key={r.id} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{r.title}</span>
                <span className="font-mono text-xs text-muted-foreground">{formatWhen(r.date)}</span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Take ${r.title} off the branch`}
                  onClick={() => onTakeOff(r.id)}
                >
                  <X />
                </Button>
              </span>
            ))}
            {free.length > 0 ? (
              <Select value="" onValueChange={onAdd}>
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
