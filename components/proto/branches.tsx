import { Link2 } from "lucide-react";

import { Chip } from "@/components/site/chip";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Diff, Proof, Tick } from "./bits";
import { arrange, type Placed } from "./graph";
import { EXAMPLES, RECORDS, forGraph, whenOf, type Rec } from "./records";

type Row = Placed<Rec>;

const X = [9, 31, 53];
const MID = 28;
const LANES = ["career", "built there", "own time"];
export const LANE_COLOR = ["var(--brand)", "var(--muted-foreground)", "var(--foreground)"];

/**
 * The lines beside one row. The career line runs through every row; a branch
 * runs between its own rows and bends back at its oldest. Each row's piece is
 * revealed downwards, one after the other, so the graph draws itself once.
 */
function Rail({ p, i, n }: { p: Row; i: number; n: number }) {
  const color = LANE_COLOR[p.lane];
  const last = i === n - 1;
  const bar = (lane: number, top: string, bottom: string) => (
    <span className="absolute w-0.5" style={{ left: X[lane] - 1, top, bottom, background: LANE_COLOR[lane] }} />
  );
  return (
    <span
      aria-hidden
      className="branch-rail pointer-events-none absolute inset-y-0 left-0 w-[70px]"
      style={{ "--at": `${Math.round((i * 640) / n)}ms`, "--for": `${Math.ceil(640 / n)}ms` } as React.CSSProperties}
    >
      {bar(0, "0", last && p.lane === 0 ? `calc(100% - ${MID}px)` : "0")}
      {p.lane !== 0 && p.up ? bar(p.lane, "0", `calc(100% - ${MID}px)`) : null}
      {p.lane !== 0 && p.down ? bar(p.lane, `${MID}px`, "0") : null}
      {p.fork ? (
        <svg className="absolute top-0 left-0" width="70" height="56" viewBox="0 0 70 56">
          <path d={`M${X[p.lane]} ${MID}C${X[p.lane]} 44 ${X[0]} 40 ${X[0]} 56`} fill="none" stroke={color} strokeWidth="2" />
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

/** The whole record, in the row: for a job or an improvement, which has no page to go to. */
function Story({ r, kids, narrow }: { r: Rec; kids: Rec[]; narrow?: boolean }) {
  return (
    <div className="pt-1 pb-8 text-[0.95rem] leading-relaxed">
      <dl className="grid max-w-3xl gap-y-1 md:grid-cols-[7.5rem_minmax(0,1fr)] md:gap-y-3">
        {r.story?.map(({ k, v }) =>
          v || (k === "what changed" && r.diff) ? (
            <div key={k} className="contents">
              <dt className={DT}>{k}</dt>
              <dd className="min-w-0">{v || <div className="[&>div]:my-1"><Diff rows={r.diff!} /></div>}</dd>
            </div>
          ) : null,
        )}
        {kids.length ? (
          <>
            <dt className={DT}>built here</dt>
            <dd>
              {kids.map((kid) => (
                <a key={kid.id} href={`#${kid.id}`} className="group/kid flex min-h-11 items-center gap-3 md:min-h-8">
                  <span className="size-2.5 shrink-0 rounded-full bg-muted-foreground" />
                  <span className="underline decoration-border underline-offset-4 group-hover/kid:text-brand">{kid.title}</span>
                </a>
              ))}
            </dd>
          </>
        ) : null}
        <dt className={DT}>proof</dt>
        <dd><Proof links={r.links} page={r.page} /></dd>
      </dl>
      <div className={cn("mt-4 mb-4 flex flex-wrap gap-1.5", !narrow && "lg:hidden")}>
        {r.stack?.map((s) => <Chip key={s}>{s}</Chip>)}
      </div>
      <p className={cn("mt-3 inline-flex min-h-8 items-center gap-2 font-mono text-xs text-muted-foreground", !narrow && "lg:mt-5")}>
        <Link2 className="size-3.5" /> glyn.dev/experience#{r.id}
      </p>
    </div>
  );
}

function RecordRow({ p, i, n, open, kids, narrow }: { p: Row; i: number; n: number; open?: boolean; kids: Rec[]; narrow?: boolean }) {
  const r = p.rec;
  return (
    <details id={r.id} name="record" open={open} className={cn("group relative scroll-mt-20 pl-[70px]", !narrow && "md:pl-[84px]")}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-md py-1.5 outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring md:-mx-2 md:gap-6 md:px-2 [&::-webkit-details-marker]:hidden">
        <Rail p={p} i={i} n={n} />
        <span className="min-w-0 flex-1">
          <span className={cn("block leading-snug group-hover:text-brand", p.lane === 0 ? "font-semibold" : "font-medium")}>
            {r.title}
            {r.org ? <span className="font-normal text-muted-foreground">, {r.org}</span> : null}
          </span>
          <span className="hidden text-sm text-muted-foreground md:block">{r.line}</span>
        </span>
        <span className={cn("hidden gap-1.5", !narrow && "lg:flex")}>
          {r.stack?.slice(0, 3).map((s) => <Chip key={s}>{s}</Chip>)}
        </span>
        <span className="shrink-0 text-right font-mono text-xs text-muted-foreground md:w-20">{whenOf(r.date)}</span>
        <Tick on={Boolean(r.links)} />
      </summary>
      {r.story ? <Story r={r} kids={kids} narrow={narrow} /> : (
        <div className="pb-6 text-sm leading-relaxed text-muted-foreground">
          <p className="md:hidden">{r.line}</p>
          {r.body ? <p>{r.body}</p> : null}
          <div className="mt-2 mb-3 flex flex-wrap gap-1.5 lg:hidden">{r.stack?.map((s) => <Chip key={s}>{s}</Chip>)}</div>
          <Proof links={r.links} page={r.page} />
        </div>
      )}
    </details>
  );
}

export function place(records: Rec[]): Row[] {
  return arrange(records.map(forGraph));
}

/** Some of the arranged rows: all of them on the page, a few around one record in the admin's preview. */
export function BranchRows({ rows, all, open, narrow }: { rows: Row[]; all: Row[]; open?: string; narrow?: boolean }) {
  return rows.map((p, i) => (
    <RecordRow
      key={p.rec.id}
      p={p}
      i={i}
      n={rows.length}
      open={p.rec.id === open}
      kids={all.filter((x) => x.rec.parent === p.rec.id && p.lane === 0).map((x) => x.rec)}
      narrow={narrow}
    />
  ));
}

function Legend() {
  return (
    <p className="mb-4 flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs text-muted-foreground">
      {LANES.map((t, i) => (
        <span key={t} className="flex items-center gap-2">
          <span className="size-2.5 rounded-full" style={{ background: LANE_COLOR[i] }} />
          {t}
        </span>
      ))}
      <span className="flex items-center gap-2 md:ml-auto">
        <Tick on /> you can check it yourself
      </span>
    </p>
  );
}

export function Branches({ open, examples }: { open?: string; examples?: boolean }) {
  const rows = place(examples ? [...RECORDS, ...EXAMPLES] : RECORDS);
  return (
    <div className="mt-10">
      <Legend />
      <BranchRows rows={rows} all={rows} open={open} />
    </div>
  );
}

const SHAPE: [lane: 0 | 1 | 2, title: string, line: string][] = [
  [2, "w-24", "w-72"], [2, "w-28", "w-80"], [2, "w-52", "w-72"], [1, "w-56", "w-60"], [1, "w-48", "w-80"],
  [0, "w-44", "w-64"], [0, "w-40", "w-72"], [0, "w-48", "w-52"], [1, "w-24", "w-72"], [1, "w-32", "w-60"], [0, "w-40", "w-64"],
];

/** The page before its records: the same rows and rail, grey and still. */
export function BranchesSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="mt-10">
      <Legend />
      <div className="relative">
        <span className="absolute top-0 bottom-7 w-0.5 bg-muted" style={{ left: X[0] - 1 }} />
        {SHAPE.map(([lane, title, line], i) => (
          <div key={i} className="relative flex min-h-14 items-center gap-3 py-1.5 pl-[70px] md:gap-6 md:pl-[84px]">
            <span className="absolute size-3 rounded-full bg-muted ring-4 ring-background" style={{ left: X[lane] - 6, top: MID - 6 }} />
            <span className="min-w-0 flex-1 space-y-2">
              <Skeleton className={cn("h-4 max-w-full animate-none", title)} />
              <Skeleton className={cn("hidden h-3 max-w-full animate-none md:block", line)} />
            </span>
            <Skeleton className="h-3 w-14 animate-none md:w-20" />
            <Skeleton className="h-3 w-5 animate-none" />
          </div>
        ))}
      </div>
    </div>
  );
}
