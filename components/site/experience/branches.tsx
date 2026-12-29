import {
  BranchRows,
  LANE_COLOR,
  LANE_NAMES,
  ROW_MIDDLE,
  railOf,
  withColors,
} from "@/components/site/experience/branch-rows";
import { OpenFromAddress } from "@/components/site/experience/open-from-address";
import { Tick } from "@/components/site/experience/proof";
import { Skeleton } from "@/components/ui/skeleton";
import type { ExperienceRow } from "@/lib/experience";
import type { GraphBranch, Lane, Placed } from "@/lib/experience-graph";
import type { TagIconMap } from "@/lib/tag-icons";
import { cn } from "@/lib/utils";

/** What the lines and the tick mean. Only the lines that are there. */
function Legend({
  lanes = [0, 1, 2],
  branches = [],
}: {
  lanes?: Exclude<Lane, 3>[];
  branches?: GraphBranch[];
}) {
  const lines = [
    ...lanes.map((lane) => ({ name: LANE_NAMES[lane] as string, color: LANE_COLOR[lane] })),
    ...withColors(branches),
  ];
  return (
    <p className="mb-4 flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs text-muted-foreground">
      {lines.map(({ name, color }) => (
        <span key={name} className="flex min-w-0 items-baseline gap-2">
          <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />
          <span className="min-w-0 wrap-break-word">{name}</span>
        </span>
      ))}
      <span aria-hidden className="flex items-center gap-2 md:ml-auto">
        <Tick on /> you can check it yourself
      </span>
    </p>
  );
}

/** The whole page's records under their legend. */
export function Branches({
  rows,
  branches,
  tagIcons,
}: {
  rows: Placed<ExperienceRow>[];
  branches: GraphBranch[];
  tagIcons?: TagIconMap;
}) {
  const lanes = ([0, 1, 2] as const).filter((lane) => rows.some((row) => row.lane === lane));
  return (
    <div className="mt-10">
      <Legend lanes={lanes} branches={branches} />
      <BranchRows rows={rows} branches={branches} tagIcons={tagIcons} draw />
      <OpenFromAddress />
    </div>
  );
}

const RAIL = railOf(3);
const SHAPE: [lane: Lane, title: string, summary: string][] = [
  [2, "w-24", "w-72"],
  [2, "w-28", "w-80"],
  [2, "w-44", "w-72"],
  [1, "w-52", "w-60"],
  [1, "w-48", "w-80"],
  [0, "w-44", "w-64"],
  [0, "w-40", "w-72"],
  [0, "w-48", "w-52"],
  [1, "w-24", "w-72"],
  [1, "w-32", "w-60"],
  [0, "w-40", "w-64"],
];

/**
 * The page before its records: the same rows and rail, grey and still. The
 * header above is already typing its command, which is enough movement.
 */
export function BranchesSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="mt-10">
      <Legend />
      <div className="relative">
        <span
          className="absolute top-0 w-0.5 bg-muted"
          style={{ left: RAIL.x(0) - 1, bottom: ROW_MIDDLE }}
        />
        {SHAPE.map(([lane, title, summary], i) => (
          <div
            key={i}
            className="relative flex min-h-14 items-center gap-3 py-1.5 pl-[70px] md:gap-6 md:pl-[84px]"
          >
            <span
              className="absolute size-3 rounded-full bg-muted ring-4 ring-background"
              style={{ left: RAIL.x(lane) - 6, top: ROW_MIDDLE - 6 }}
            />
            <span className="min-w-0 flex-1 space-y-2">
              <Skeleton className={cn("h-4 max-w-full animate-none", title)} />
              <Skeleton className={cn("hidden h-3 max-w-full animate-none md:block", summary)} />
            </span>
            <Skeleton className="h-3 w-14 animate-none md:w-20" />
            <Skeleton className="h-3 w-5 animate-none" />
          </div>
        ))}
      </div>
    </div>
  );
}
