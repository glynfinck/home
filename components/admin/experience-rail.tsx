import { LANE_COLOR } from "@/components/site/experience/branch-rows";
import type { Lane, Placed } from "@/lib/experience-graph";

/** Each line's distance from the left: closer together than on the site. */
const X = [5, 19, 33];
const WIDTH = 40;

/**
 * The Experience page's lines (`Rail` in branch-rows.tsx) beside one row of
 * the admin's list, at whatever height the row has. An archived record has no
 * place in the graph, so it gets a hollow dot and no line.
 */
export function ExperienceRail({
  row,
  last,
}: {
  row: Pick<Placed<unknown>, "lane" | "up" | "down" | "fork"> | { lane: null };
  /** The graph's last row, where the career line ends. */
  last: boolean;
}) {
  const line = (lane: Lane, from: string, to: string) => (
    <span
      className="absolute w-0.5"
      style={{ left: X[lane] - 1, top: from, bottom: `calc(100% - ${to})`, background: LANE_COLOR[lane] }}
    />
  );
  const dot = "absolute top-(--middle) size-2.5 -translate-1/2 rounded-full";
  if (row.lane === null) {
    return (
      <span className="block" style={{ width: WIDTH }}>
        <span className={dot} style={{ left: X[0], boxShadow: "inset 0 0 0 1px var(--border)" }} />
      </span>
    );
  }
  const { lane, up, down, fork } = row;
  return (
    <span className="block" style={{ width: WIDTH }}>
      {line(0, "0%", last && lane === 0 ? "var(--middle)" : "100%")}
      {lane !== 0 && up ? line(lane, "0%", "var(--middle)") : null}
      {lane !== 0 && down ? line(lane, "var(--middle)", "100%") : null}
      {fork ? (
        <svg
          className="absolute top-(--middle) left-0 h-[calc(100%-var(--middle))]"
          width={WIDTH}
          viewBox={`0 0 ${WIDTH} 28`}
          preserveAspectRatio="none"
        >
          <path
            d={`M${X[lane]} 0C${X[lane]} 16 ${X[0]} 12 ${X[0]} 28`}
            fill="none"
            stroke={LANE_COLOR[lane]}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      ) : null}
      <span className={`${dot} ring-[3px] ring-background`} style={{ left: X[lane], background: LANE_COLOR[lane] }} />
    </span>
  );
}
