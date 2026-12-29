import { GitBranch, GitMerge, Link2 } from "lucide-react";

import { Diff, Proof, Tick } from "@/components/site/experience/proof";
import { Highlights } from "@/components/site/highlights";
import { StackBadge } from "@/components/site/stack-badge";
import { formatWhen, type ExperienceRow } from "@/lib/experience";
import type { GraphBranch, Lane, Placed } from "@/lib/experience-graph";
import type { TagIconMap } from "@/lib/tag-icons";
import { cn } from "@/lib/utils";

/**
 * Experience records as `git log --graph` draws commits: the career line on
 * the left, what was built at each job beside it, his own projects on a third
 * line, and named branches that merge back at what they led to. Each row opens
 * in place, one at a time, and holds the whole record.
 * lib/experience-graph.ts decides the order and the lines.
 */

type Row = Placed<ExperienceRow>;

/** The height of a row's dot. */
export const ROW_MIDDLE = 28;

/** How many technologies a wide row shows beside its title. */
const ROW_STACK = 3;

/**
 * How far apart the lines are, for as many columns as the graph has. Three is
 * the usual, and the most without a named branch. More sit closer together,
 * so a phone keeps its room for words. The clear ring around a dot stays off
 * the lines beside it.
 */
export function railOf(columns: number) {
  const gap = [22, 18, 15, 12][Math.max(columns - 3, 0)] ?? 10;
  const x = (column: number) => 9 + column * gap;
  return {
    x,
    width: x(Math.max(columns, 3) - 1) + 17,
    dot: gap > 10 ? "size-3 ring-4" : "size-2.5 ring-3",
  };
}
export type Rail = ReturnType<typeof railOf>;

export const columnsOf = (rows: Pick<Placed<unknown>, "column" | "passing" | "merges">[]) =>
  1 + Math.max(0, ...rows.flatMap((r) => [r.column, ...[...r.passing, ...r.merges].map((l) => l.column)]));

/** The column a row's line bends back to, where it forks: a branch it broke off from, or the career line. */
export const baseColumn = (p: Pick<Placed<unknown>, "base">) => p.base?.column ?? 0;

export const LANE_NAMES = ["career", "built there", "own time"] as const;
export const LANE_COLOR: Record<Exclude<Lane, 3>, string> = {
  0: "var(--brand)",
  1: "var(--muted-foreground)",
  2: "var(--foreground)",
};
/** Named branches take these in turn. Each says its name, so colour isn't all there is. */
const BRANCH_COLORS = ["var(--series-3)", "var(--series-2)", "var(--series-4)", "var(--series-5)"];

export type Branch = GraphBranch & { color: string };
export const withColors = (branches: GraphBranch[]): Branch[] =>
  branches.map((b, i) => ({ ...b, color: BRANCH_COLORS[i % BRANCH_COLORS.length] }));

/** What colour each line is. */
export const colorsOf = (branches: Branch[]) => {
  const named = new Map(branches.map((b) => [b.id, b.color]));
  return {
    row: (p: Pick<Placed<unknown>, "lane" | "branch">) =>
      p.lane === 3 ? named.get(p.branch!)! : LANE_COLOR[p.lane],
    branch: (id: string) => named.get(id)!,
  };
};

/** How long the whole graph takes to draw itself. */
const DRAW_MS = 640;

/** A row's turn in drawing the graph: where it comes, out of how many. */
type Turn = { at: number; of: number };

/** The bend from a row's dot to the line it came from, or that merges in there. */
const bend = (x: number, to: number) =>
  `M${x} ${ROW_MIDDLE}C${x} ${ROW_MIDDLE + 16} ${to} ${ROW_MIDDLE + 12} ${to} ${ROW_MIDDLE * 2}`;

/**
 * The lines beside one row. The career line runs through every row; a branch
 * runs between its own rows and bends back at its oldest. A named one goes
 * past the rows between, and bends in again at what it led to. On the page
 * each row's piece appears downwards after the one above it, once
 * (globals.css).
 */
function Lines({
  placed: p,
  last,
  turn,
  rail,
  branches,
}: {
  placed: Row;
  last: boolean;
  turn?: Turn;
  rail: Rail;
  branches: Branch[];
}) {
  const colors = colorsOf(branches);
  const color = colors.row(p);
  const x = rail.x(p.column);
  const line = (column: number, background: string, top: string, bottom: string) => (
    <span
      key={`${column} ${top}`}
      className="absolute w-0.5"
      style={{ left: rail.x(column) - 1, top, bottom, background }}
    />
  );
  const middle = `calc(100% - ${ROW_MIDDLE}px)`;
  /** What the bends below the dot run into. An open row is taller than they are. */
  const joined = [...p.merges, ...(p.base ? [p.base] : [])];
  return (
    <span
      aria-hidden
      className={cn("pointer-events-none absolute inset-y-0 left-0", turn && "branch-rail")}
      style={
        {
          width: rail.width,
          ...(turn && {
            "--at": `${Math.round((turn.at * DRAW_MS) / turn.of)}ms`,
            "--for": `${Math.ceil(DRAW_MS / turn.of)}ms`,
          }),
        } as React.CSSProperties
      }
    >
      {p.passing.map((l) => line(l.column, colors.branch(l.branch), "0", "0"))}
      {line(0, LANE_COLOR[0], "0", last && p.lane === 0 ? middle : "0")}
      {p.lane !== 0 && p.up ? line(p.column, color, "0", middle) : null}
      {p.lane !== 0 && p.down ? line(p.column, color, `${ROW_MIDDLE}px`, "0") : null}
      {p.fork || p.merges.length > 0 ? (
        <svg
          className="absolute top-0 left-0"
          width={rail.width}
          height={ROW_MIDDLE * 2}
          fill="none"
          strokeWidth="2"
        >
          {p.fork ? <path d={bend(x, rail.x(baseColumn(p)))} stroke={color} /> : null}
          {p.merges.map((l) => (
            <path key={l.branch} d={bend(x, rail.x(l.column))} stroke={colors.branch(l.branch)} />
          ))}
        </svg>
      ) : null}
      {joined.map((l) => line(l.column, colors.branch(l.branch), `${ROW_MIDDLE * 2}px`, "0"))}
      <span
        className={cn(
          "absolute -translate-1/2 rounded-full ring-background group-open:outline-2 group-open:outline-offset-2 group-open:outline-foreground",
          rail.dot,
        )}
        style={{ left: x, top: ROW_MIDDLE, background: color }}
      />
    </span>
  );
}

/** A named branch's name, in its colour: at its newest record, and at what it led to. */
export function BranchName({
  branch,
  merged,
  oneLine,
}: {
  branch: Branch;
  merged?: boolean;
  /** For rows of a fixed height: smaller, and cut short when it doesn't fit. */
  oneLine?: boolean;
}) {
  const Icon = merged ? GitMerge : GitBranch;
  return (
    <span
      className={cn(
        "flex w-fit max-w-full min-w-0 gap-1.5 font-mono font-normal text-muted-foreground",
        oneLine ? "items-center text-[11px]" : "items-start text-xs",
      )}
    >
      <Icon
        aria-hidden
        className={cn("size-3 shrink-0", !oneLine && "mt-0.5")}
        style={{ color: branch.color }}
      />
      <span className={cn("min-w-0", oneLine ? "truncate" : "wrap-break-word")}>
        {/* A narrow row has the room for the name only, and the icon says it. */}
        {merged ? <span className={cn(oneLine && "max-sm:sr-only")}>merged </span> : null}
        {branch.name}
      </span>
    </span>
  );
}

const DT = "mt-3 font-mono text-xs text-muted-foreground md:mt-0 md:pt-1";

/** Everything the record says, under its row. */
function Story({
  row,
  built,
  ledHere,
  branch,
  from,
  ledTo,
  tagIcons,
  preview,
}: {
  row: ExperienceRow;
  tagIcons?: TagIconMap;
  preview?: boolean;
} & Around) {
  const link = (to: ExperienceRow) =>
    preview ? (
      to.title
    ) : (
      <a
        href={`#${to.slug}`}
        className="underline decoration-border underline-offset-4 hover:text-brand"
      >
        {to.title}
      </a>
    );
  const list = (rows: ExperienceRow[], color: string) =>
    rows.map((child) => (
      <span key={child.id} className="flex min-h-11 items-center gap-3 md:min-h-8">
        <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />
        <span className="min-w-0">{link(child)}</span>
      </span>
    ));
  return (
    <div className="pt-1 pb-8 text-[0.95rem] leading-relaxed">
      <p className="mb-3 text-muted-foreground md:hidden">{row.summary}</p>
      <dl className="grid max-w-3xl gap-y-1 md:grid-cols-[7.5rem_minmax(0,1fr)] md:gap-y-3">
        {row.ended ? (
          <>
            <dt className={DT}>when</dt>
            <dd>
              {formatWhen(row.date)} to {formatWhen(row.ended)}
            </dd>
          </>
        ) : null}
        {row.parts.map((part) => (
          <div key={part.key} className="contents">
            <dt className={DT}>{part.label}</dt>
            <dd className="min-w-0 space-y-2">
              {part.changes.length > 0 ? <Diff changes={part.changes} className="my-1" /> : null}
              {part.text ? <p className="whitespace-pre-line">{part.text}</p> : null}
            </dd>
          </div>
        ))}
        {row.teamSize ? (
          <>
            <dt className={DT}>team</dt>
            <dd>{row.teamSize === 1 ? "just me" : `${row.teamSize} people`}</dd>
          </>
        ) : null}
        {row.highlights.length > 0 ? (
          <>
            <dt className={DT}>in numbers</dt>
            <dd className="min-w-0">
              <Highlights items={row.highlights} className="my-1 max-w-xl" />
            </dd>
          </>
        ) : null}
        {built.length > 0 ? (
          <>
            <dt className={DT}>built here</dt>
            <dd>{list(built, LANE_COLOR[1])}</dd>
          </>
        ) : null}
        {ledHere.map(({ branch: other, rows }) => (
          <div key={other.id} className="contents">
            <dt className={DT}>led here</dt>
            <dd>
              <BranchName branch={other} />
              {list(rows, other.color)}
            </dd>
          </div>
        ))}
        {branch ? (
          <>
            <dt className={DT}>branch</dt>
            <dd>
              {branch.name}
              {from ? `, which broke off from ${from.name}` : null}
              {ledTo ? (
                <>
                  {from ? " and" : ", which"} led to {link(ledTo)}
                </>
              ) : null}
            </dd>
          </>
        ) : null}
        <dt className={DT}>proof</dt>
        <dd>
          <Proof row={row} newTab={preview} />
        </dd>
      </dl>
      {row.stack.length > 0 ? (
        <div
          className={cn(
            "mt-4 flex flex-wrap gap-1.5",
            // On a wide page the row above already shows this many.
            !preview && row.stack.length <= ROW_STACK && "lg:hidden",
          )}
        >
          {row.stack.map((tag) => (
            <StackBadge key={tag} tag={tag} tagIcons={tagIcons} />
          ))}
        </div>
      ) : null}
      <Address slug={row.slug} preview={preview} />
    </div>
  );
}

/** The record's own address: a link to itself, except in the editor's preview. */
function Address({ slug, preview }: { slug: string; preview?: boolean }) {
  const className =
    "mt-2 inline-flex min-h-11 items-center gap-2 font-mono text-xs text-muted-foreground md:min-h-8";
  const address = (
    <>
      <Link2 aria-hidden className="size-3.5 shrink-0" />
      <span className="min-w-0 break-all">glyn.dev/experience#{slug}</span>
    </>
  );
  return preview ? (
    <p className={className}>{address}</p>
  ) : (
    <a href={`#${slug}`} className={cn(className, "hover:text-brand")}>
      {address}
    </a>
  );
}

/** What a row's story says about the rows around it. */
type Around = {
  /** The records under a job or degree. */
  built: ExperienceRow[];
  /** The named branches that merge into it, with their records. */
  ledHere: { branch: Branch; rows: ExperienceRow[] }[];
  /** The named branch it is on, the one that broke off from, and what it led to. */
  branch?: Branch;
  from?: Branch;
  ledTo?: ExperienceRow;
};

function RecordRow({
  placed,
  last,
  turn,
  open,
  tip,
  around,
  rail,
  branches,
  tagIcons,
  preview,
}: {
  placed: Row;
  last: boolean;
  turn?: Turn;
  open?: boolean;
  /** Its named branch's newest record, which carries the name. */
  tip: boolean;
  around: Around;
  rail: Rail;
  branches: Branch[];
  tagIcons?: TagIconMap;
  preview?: boolean;
}) {
  const { rec: row, lane } = placed;
  return (
    <details
      id={preview ? undefined : row.slug}
      name="record"
      open={open}
      className={cn("group relative scroll-mt-20 pl-(--rail)", !preview && "md:pl-[calc(var(--rail)+14px)]")}
      style={{ "--rail": `${rail.width}px` } as React.CSSProperties}
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-md py-1.5 outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring md:-mx-2 md:gap-6 md:px-2 [&::-webkit-details-marker]:hidden">
        <Lines placed={placed} last={last} turn={turn} rail={rail} branches={branches} />
        <span className="min-w-0 flex-1">
          {/* A wide row keeps its height, and so its dot in the middle, with a branch's name in it. */}
          <span className="md:flex md:flex-wrap md:items-baseline md:gap-x-3">
            <span
              className={cn(
                "block leading-snug wrap-anywhere group-hover:text-brand",
                lane === 0 ? "font-semibold" : "font-medium",
              )}
            >
              {row.title}
              {row.organisation ? (
                <span className="font-normal text-muted-foreground">, {row.organisation}</span>
              ) : null}
            </span>
            {tip && around.branch ? <BranchName branch={around.branch} /> : null}
            {around.ledHere.map(({ branch }) => (
              <BranchName key={branch.id} branch={branch} merged />
            ))}
          </span>
          <span className="hidden text-sm text-muted-foreground md:block">{row.summary}</span>
        </span>
        {/* Level with the dot, however tall the words make the row. */}
        <span className={cn("hidden h-11 items-center gap-1.5 self-start", !preview && "lg:flex")}>
          {row.stack.slice(0, ROW_STACK).map((tag) => (
            <StackBadge key={tag} tag={tag} tagIcons={tagIcons} />
          ))}
        </span>
        <span className="flex h-11 shrink-0 items-center justify-end self-start font-mono text-xs text-muted-foreground md:w-20">
          {formatWhen(row.date)}
        </span>
        <span className="flex h-11 shrink-0 items-center self-start">
          <Tick on={row.links.length > 0} />
        </span>
      </summary>
      <Story row={row} tagIcons={tagIcons} preview={preview} {...around} />
    </details>
  );
}

/**
 * The placed rows: all of them on the page, where `draw` has the lines draw
 * themselves once, or a few around one record in the admin's preview, where
 * `preview` keeps each row to its pane's width and its links from leaving the
 * editor.
 */
export function BranchRows({
  rows,
  all = rows,
  branches = [],
  open,
  tagIcons,
  draw,
  preview,
}: {
  rows: Row[];
  /** Every placed row, when `rows` is only some of them: a job lists what was built there. */
  all?: Row[];
  /** The named branches, as `arrange` was given them. */
  branches?: GraphBranch[];
  /** The id of the row that starts open. */
  open?: string;
  tagIcons?: TagIconMap;
  draw?: boolean;
  preview?: boolean;
}) {
  const colored = withColors(branches);
  const rail = railOf(columnsOf(all));
  const on = (id: string) => all.filter((other) => other.branch === id).map((other) => other.rec);

  return rows.map((placed, i) => {
    const branch = colored.find((b) => b.id === placed.branch);
    return (
      <RecordRow
        key={placed.rec.id}
        placed={placed}
        last={i === rows.length - 1 && placed === all.at(-1)}
        turn={draw ? { at: i, of: rows.length } : undefined}
        open={placed.rec.id === open}
        tip={branch !== undefined && on(branch.id)[0].id === placed.rec.id}
        around={{
          built:
            placed.lane === 0
              ? all.filter((other) => other.rec.parent === placed.rec.id).map((other) => other.rec)
              : [],
          ledHere: placed.merges.map((l) => ({
            branch: colored.find((b) => b.id === l.branch)!,
            rows: on(l.branch),
          })),
          branch,
          from: colored.find((b) => b.id === branch?.from),
          ledTo: branch && all.find((other) => other.merges.some((l) => l.branch === branch.id))?.rec,
        }}
        rail={rail}
        branches={colored}
        tagIcons={tagIcons}
        preview={preview}
      />
    );
  });
}
