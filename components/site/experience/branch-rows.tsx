import { Link2 } from "lucide-react";

import { Diff, Proof, Tick } from "@/components/site/experience/proof";
import { Highlights } from "@/components/site/highlights";
import { StackBadge } from "@/components/site/stack-badge";
import { formatWhen, type ExperienceRow } from "@/lib/experience";
import type { Lane, Placed } from "@/lib/experience-graph";
import type { TagIconMap } from "@/lib/tag-icons";
import { cn } from "@/lib/utils";

/**
 * Experience records as `git log --graph` draws commits: the career line on
 * the left, what was built at each job beside it, his own projects on a third
 * line. Each row opens in place, one at a time, and holds the whole record.
 * lib/experience-graph.ts decides the order and the lines.
 */

type Row = Placed<ExperienceRow>;

/** Each line's distance from the left, and the height of a row's dot. */
const X = [9, 31, 53];
const MID = 28;

export const LANE_NAMES = ["career", "built there", "own time"] as const;
export const LANE_COLOR: Record<Lane, string> = {
  0: "var(--brand)",
  1: "var(--muted-foreground)",
  2: "var(--foreground)",
};

/**
 * The lines beside one row. The career line runs through every row; a branch
 * runs between its own rows and bends back at its oldest.
 */
function Rail({ placed: p, last }: { placed: Row; last: boolean }) {
  const color = LANE_COLOR[p.lane];
  const line = (lane: Lane, top: string, bottom: string) => (
    <span
      className="absolute w-0.5"
      style={{ left: X[lane] - 1, top, bottom, background: LANE_COLOR[lane] }}
    />
  );
  return (
    <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-[70px]">
      {line(0, "0", last && p.lane === 0 ? `calc(100% - ${MID}px)` : "0")}
      {p.lane !== 0 && p.up ? line(p.lane, "0", `calc(100% - ${MID}px)`) : null}
      {p.lane !== 0 && p.down ? line(p.lane, `${MID}px`, "0") : null}
      {p.fork ? (
        <svg className="absolute top-0 left-0" width="70" height="56" viewBox="0 0 70 56">
          <path
            d={`M${X[p.lane]} ${MID}C${X[p.lane]} 44 ${X[0]} 40 ${X[0]} 56`}
            fill="none"
            stroke={color}
            strokeWidth="2"
          />
        </svg>
      ) : null}
      <span
        className="absolute size-3 rounded-full ring-4 ring-background group-open:outline-2 group-open:outline-offset-2 group-open:outline-foreground"
        style={{ left: X[p.lane] - 6, top: MID - 6, background: color }}
      />
    </span>
  );
}

const DT = "mt-3 font-mono text-xs text-muted-foreground md:mt-0 md:pt-1";

/** Everything the record says, under its row. */
function Story({
  row,
  children: built,
  tagIcons,
  preview,
}: {
  row: ExperienceRow;
  /** What was built there: the records under a job or degree. */
  children: ExperienceRow[];
  tagIcons?: TagIconMap;
  preview?: boolean;
}) {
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
            <dd>
              {built.map((child) => (
                <span key={child.id} className="flex min-h-11 items-center gap-3 md:min-h-8">
                  <span
                    aria-hidden
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ background: LANE_COLOR[1] }}
                  />
                  {preview ? (
                    child.title
                  ) : (
                    <a
                      href={`#${child.slug}`}
                      className="underline decoration-border underline-offset-4 hover:text-brand"
                    >
                      {child.title}
                    </a>
                  )}
                </span>
              ))}
            </dd>
          </>
        ) : null}
        <dt className={DT}>proof</dt>
        <dd>
          <Proof row={row} newTab={preview} />
        </dd>
      </dl>
      {row.stack.length > 0 ? (
        <div className={cn("mt-4 flex flex-wrap gap-1.5", !preview && "lg:hidden")}>
          {row.stack.map((tag) => (
            <StackBadge key={tag} tag={tag} tagIcons={tagIcons} />
          ))}
        </div>
      ) : null}
      <p className="mt-4 flex items-center gap-2 font-mono text-xs text-muted-foreground">
        <Link2 aria-hidden className="size-3.5 shrink-0" />
        <span className="min-w-0 break-all">glyn.dev/experience#{row.slug}</span>
      </p>
    </div>
  );
}

function RecordRow({
  placed,
  last,
  open,
  built,
  tagIcons,
  preview,
}: {
  placed: Row;
  last: boolean;
  open?: boolean;
  built: ExperienceRow[];
  tagIcons?: TagIconMap;
  preview?: boolean;
}) {
  const { rec: row, lane } = placed;
  return (
    <details
      id={preview ? undefined : row.slug}
      name="record"
      open={open}
      className={cn("group relative scroll-mt-20 pl-[70px]", !preview && "md:pl-[84px]")}
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-md py-1.5 outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring md:-mx-2 md:gap-6 md:px-2 [&::-webkit-details-marker]:hidden">
        <Rail placed={placed} last={last} />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block leading-snug group-hover:text-brand",
              lane === 0 ? "font-semibold" : "font-medium",
            )}
          >
            {row.title}
            {row.organisation ? (
              <span className="font-normal text-muted-foreground">, {row.organisation}</span>
            ) : null}
          </span>
          <span className="hidden text-sm text-muted-foreground md:block">{row.summary}</span>
        </span>
        <span className={cn("hidden gap-1.5", !preview && "lg:flex")}>
          {row.stack.slice(0, 3).map((tag) => (
            <StackBadge key={tag} tag={tag} tagIcons={tagIcons} />
          ))}
        </span>
        <span className="shrink-0 text-right font-mono text-xs text-muted-foreground md:w-20">
          {formatWhen(row.date)}
        </span>
        <Tick on={row.links.length > 0} />
      </summary>
      <Story row={row} tagIcons={tagIcons} preview={preview}>
        {built}
      </Story>
    </details>
  );
}

/**
 * Some of the placed rows: a few around one record in the admin's preview,
 * where `preview` keeps each row to its pane's width and its links from
 * leaving the editor.
 */
export function BranchRows({
  rows,
  all = rows,
  open,
  tagIcons,
  preview,
}: {
  rows: Row[];
  /** Every placed row, when `rows` is only some of them: a job lists what was built there. */
  all?: Row[];
  /** The id of the row that starts open. */
  open?: string;
  tagIcons?: TagIconMap;
  preview?: boolean;
}) {
  return rows.map((placed, i) => (
    <RecordRow
      key={placed.rec.id}
      placed={placed}
      last={i === rows.length - 1 && placed === all.at(-1)}
      open={placed.rec.id === open}
      built={
        placed.lane === 0
          ? all.filter((other) => other.rec.parent === placed.rec.id).map((other) => other.rec)
          : []
      }
      tagIcons={tagIcons}
      preview={preview}
    />
  ));
}
