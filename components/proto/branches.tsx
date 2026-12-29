import { Link2 } from "lucide-react";

import { Chip } from "@/components/site/chip";
import { cn } from "@/lib/utils";
import { Diff, Proof, Tick } from "./bits";
import { RECORDS, type Rec } from "./records";

const X = [9, 31, 53];
const MID = 28;
const COLOR = ["var(--brand)", "var(--muted-foreground)", "var(--foreground)"];

/** The lines beside one row: career always, the row's own branch, and the bends where a branch leaves or joins. */
function Rail({ i }: { i: number }) {
  const r = RECORDS[i];
  // A row is joined from above by its own branch, or by the bend out of the degree.
  const above = r.lane !== 0 && (RECORDS[i - 1]?.lane === r.lane || RECORDS[i - 1]?.id === "ubc");
  const below = RECORDS[i + 1]?.lane === r.lane && r.lane !== 0;
  const joins = r.lane === 0 && RECORDS[i + 1]?.lane === 1 && r.id === "ubc";
  const leaves = r.lane !== 0 && !below;
  const last = i === RECORDS.length - 1;
  const bar = (lane: number, top: string, bottom: string) => (
    <span aria-hidden className="absolute w-0.5" style={{ left: X[lane] - 1, top, bottom, background: COLOR[lane] }} />
  );
  const bend = (from: number, to: number, c: string) => (
    <svg aria-hidden className="absolute top-0 left-0" width="70" height="56" viewBox="0 0 70 56">
      <path d={`M${X[from]} ${MID}C${X[from]} 44 ${X[to]} 40 ${X[to]} 56`} fill="none" stroke={c} strokeWidth="2" />
    </svg>
  );
  return (
    <>
      {bar(0, "0", last ? "calc(100% - 56px)" : "0")}
      {r.lane !== 0 && above ? bar(r.lane, "0", `calc(100% - ${MID}px)`) : null}
      {r.lane !== 0 && below ? bar(r.lane, `${MID}px`, "0") : null}
      {leaves ? bend(r.lane, 0, COLOR[r.lane]) : null}
      {joins ? bend(0, 1, COLOR[1]) : null}
      <span
        aria-hidden
        className="absolute size-3 rounded-full ring-4 ring-background group-open:outline-2 group-open:outline-offset-2 group-open:outline-foreground"
        style={{ left: X[r.lane] - 6, top: MID - 6, background: COLOR[r.lane] }}
      />
    </>
  );
}

/** The whole record, in the row: for a job or an improvement, which has no page to go to. */
function Story({ r }: { r: Rec }) {
  return (
    <div className="pt-1 pb-8 text-[0.95rem] leading-relaxed">
      <dl className="grid max-w-3xl gap-y-1 md:grid-cols-[7.5rem_minmax(0,1fr)] md:gap-y-3">
        {r.story?.map(({ k, v }) => (
          <div key={k} className="contents">
            <dt className="mt-3 font-mono text-xs text-muted-foreground md:mt-0 md:pt-1">{k}</dt>
            <dd>{v || <div className="[&>div]:my-1">{r.diff ? <Diff rows={r.diff} /> : null}</div>}</dd>
          </div>
        ))}
        {r.kids ? (
          <>
            <dt className="mt-3 font-mono text-xs text-muted-foreground md:mt-0 md:pt-1">built here</dt>
            <dd>
              {r.kids.map((id) => {
                const kid = RECORDS.find((x) => x.id === id)!;
                return (
                  <a key={id} href={`#${id}`} className="group/kid flex min-h-11 items-center gap-3 md:min-h-8">
                    <span className="size-2.5 shrink-0 rounded-full bg-muted-foreground" />
                    <span className="underline decoration-border underline-offset-4 group-hover/kid:text-brand">{kid.title}</span>
                  </a>
                );
              })}
            </dd>
          </>
        ) : null}
        <dt className="mt-3 font-mono text-xs text-muted-foreground md:mt-0 md:pt-1">proof</dt>
        <dd><Proof links={r.links} page={r.page} /></dd>
      </dl>
      <div className="mt-4 mb-4 flex flex-wrap gap-1.5 lg:hidden">{r.stack?.map((s) => <Chip key={s}>{s}</Chip>)}</div>
      <p className="mt-3 inline-flex min-h-8 items-center gap-2 font-mono text-xs text-muted-foreground lg:mt-5">
        <Link2 className="size-3.5" /> glyn.dev/experience#{r.id}
      </p>
    </div>
  );
}

function Row({ r, i, open }: { r: Rec; i: number; open?: string }) {
  return (
    <details id={r.id} name="record" open={r.id === open} className="group relative scroll-mt-20 pl-[70px] md:pl-[84px]">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-md py-1.5 outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring md:-mx-2 md:gap-6 md:px-2 [&::-webkit-details-marker]:hidden">
        <Rail i={i} />
        <span className="min-w-0 flex-1">
          <span className={cn("block leading-snug group-hover:text-brand", r.strong ? "font-semibold" : "font-medium")}>
            {r.title}
            {r.org ? <span className="font-normal text-muted-foreground">, {r.org}</span> : null}
          </span>
          <span className="hidden text-sm text-muted-foreground md:block">{r.line}</span>
        </span>
        <span className="hidden gap-1.5 lg:flex">
          {r.stack?.slice(0, 3).map((s) => <Chip key={s}>{s}</Chip>)}
        </span>
        <span className="shrink-0 text-right font-mono text-xs text-muted-foreground md:w-20">{r.when}</span>
        <Tick on={Boolean(r.links)} />
      </summary>
      {r.story ? <Story r={r} /> : (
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

export function Branches({ open }: { open?: string }) {
  return (
    <div className="mt-10">
      <p className="mb-4 flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs text-muted-foreground">
        {["career", "built there", "own time"].map((t, i) => (
          <span key={t} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ background: COLOR[i] }} />
            {t}
          </span>
        ))}
        <span className="flex items-center gap-2 md:ml-auto">
          <Tick on /> you can check it yourself
        </span>
      </p>
      {RECORDS.map((r, i) => (
        <Row key={r.id} r={r} i={i} open={open} />
      ))}
    </div>
  );
}
