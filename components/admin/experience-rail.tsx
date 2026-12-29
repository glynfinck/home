import {
  LANE_COLOR,
  baseColumn,
  colorsOf,
  columnsOf,
  type Branch,
} from "@/components/site/experience/branch-rows";
import type { Placed } from "@/lib/experience-graph";

/** The lines are closer together here than on the site. */
export function adminRailOf(rows: Parameters<typeof columnsOf>[0]) {
  const columns = Math.max(columnsOf(rows), 3);
  const gap = columns === 3 ? 14 : columns < 6 ? 12 : 10;
  return { x: (column: number) => 5 + column * gap, width: 5 + (columns - 1) * gap + 7 };
}

/**
 * The Experience page's lines (`Lines` in branch-rows.tsx) beside one row of
 * the admin's list, at whatever height the row has. An archived record has no
 * place in the graph, so it gets a hollow dot and no line.
 */
export function ExperienceRail({
  row,
  last,
  rail: { x, width },
  branches,
}: {
  row: Placed<unknown> | { lane: null };
  /** The graph's last row, where the career line ends. */
  last: boolean;
  rail: ReturnType<typeof adminRailOf>;
  branches: Branch[];
}) {
  const line = (column: number, background: string, from: string, to: string) => (
    <span
      key={column}
      className="absolute w-0.5"
      style={{ left: x(column) - 1, top: from, bottom: `calc(100% - ${to})`, background }}
    />
  );
  const dot = "absolute top-(--middle) size-2.5 -translate-1/2 rounded-full";
  if (row.lane === null) {
    return (
      <span className="block" style={{ width }}>
        <span className={dot} style={{ left: x(0), boxShadow: "inset 0 0 0 1px var(--border)" }} />
      </span>
    );
  }
  const { lane, column, up, down, fork, passing, merges } = row;
  const colors = colorsOf(branches);
  const color = colors.row(row);
  const bend = (to: number) => `M${x(column)} 0C${x(column)} 16 ${x(to)} 12 ${x(to)} 28`;
  return (
    <span className="block" style={{ width }}>
      {passing.map((l) => line(l.column, colors.branch(l.branch), "0%", "100%"))}
      {line(0, LANE_COLOR[0], "0%", last && lane === 0 ? "var(--middle)" : "100%")}
      {lane !== 0 && up ? line(column, color, "0%", "var(--middle)") : null}
      {lane !== 0 && down ? line(column, color, "var(--middle)", "100%") : null}
      {fork || merges.length > 0 ? (
        <svg
          className="absolute top-(--middle) left-0 h-[calc(100%-var(--middle))]"
          width={width}
          viewBox={`0 0 ${width} 28`}
          preserveAspectRatio="none"
          fill="none"
          strokeWidth="2"
        >
          {fork ? (
            <path d={bend(baseColumn(row))} stroke={color} vectorEffect="non-scaling-stroke" />
          ) : null}
          {merges.map((l) => (
            <path
              key={l.branch}
              d={bend(l.column)}
              stroke={colors.branch(l.branch)}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      ) : null}
      <span className={`${dot} ring-[3px] ring-background`} style={{ left: x(column), background: color }} />
    </span>
  );
}
