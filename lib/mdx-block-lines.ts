/**
 * Marks each top-level block of the admin preview with the source line it
 * starts on (`data-line="12"`), so the editor can tell which paragraph,
 * heading or embed an edit touches before the new render arrives.
 *
 * Preview-only: the public pages never get these attributes.
 *
 * Two plugins, one at each end of the rehype chain. Some plugins replace a
 * block outright and drop its position (KaTeX turns display maths into a new
 * element), so the first records every block's line while the positions are
 * all still there, and the last writes them onto whatever stands in each
 * place by then. MDX components (`<Callout>`, `<Chart>`) get the line as a
 * `data-line` prop, which `withBlockLine` passes on to the element they draw.
 */

type Node = {
  type: string;
  position?: { start: { line: number } };
  properties?: Record<string, unknown>;
  attributes?: { type: string; name: string; value?: unknown }[];
};
type Root = { children: Node[] };
type File = { data: Record<string, unknown> };

const KEY = "blockLines";

export function rehypeRecordBlockLines() {
  return (tree: Root, file: File) => {
    file.data[KEY] = tree.children.map((node) => node.position?.start.line);
  };
}

export function rehypeMarkBlockLines() {
  return (tree: Root, file: File) => {
    const recorded = file.data[KEY] as (number | undefined)[] | undefined;
    const sameShape = recorded?.length === tree.children.length;
    tree.children.forEach((node, i) => {
      const line = (sameShape ? recorded![i] : undefined) ?? node.position?.start.line;
      if (!line) return;
      if (node.type === "element") {
        node.properties = { ...node.properties, dataLine: line };
      } else if (node.type === "mdxJsxFlowElement" && node.attributes) {
        node.attributes.push({ type: "mdxJsxAttribute", name: "data-line", value: String(line) });
      }
    });
  };
}

/**
 * Lines (1-based) of `before` that changed to make `after`: the first and
 * last line that differ, or `null` if nothing did. For a pure insertion
 * `last` is `first - 1`: the new lines go in before line `first`.
 */
export function changedLines(before: string, after: string): { first: number; last: number } | null {
  if (before === after) return null;
  const a = before.split("\n");
  const b = after.split("\n");
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA--;
    endB--;
  }
  return { first: start + 1, last: endA + 1 };
}

/**
 * Which rendered blocks an edit touches. `starts` are the blocks' first
 * lines in order (from `data-line`, `undefined` for a block without one,
 * which counts as part of the block before it); `source` is the text they
 * were rendered from. Each block runs to its last non-blank line before the
 * next block, plus the line straight after it (a line typed there joins the
 * paragraph).
 *
 * Returns the indexes of the touched blocks, or, when the edit sits in the
 * gap between blocks (a new paragraph), `{ before }`: the index of the block
 * the new one will appear in front of (`starts.length` for the end).
 */
export function blocksTouched(
  starts: (number | undefined)[],
  source: string,
  change: { first: number; last: number },
): { blocks: number[] } | { before: number } {
  const lines = source.split("\n");
  const isBlank = (line: number) => !(lines[line - 1] ?? "").trim();

  // Fill in blocks without a line from the one before them.
  const known = starts.map((start, i) => start ?? starts.slice(0, i).findLast((s) => s !== undefined));
  const ranges = known.map((start, i) => {
    const next = known.slice(i + 1).find((s) => s !== undefined && s !== start);
    let end = (next ?? lines.length + 1) - 1;
    while (start !== undefined && end > start && isBlank(end)) end--;
    return start === undefined ? null : { start, end: end + 1 };
  });

  // An edit touches the blocks its lines overlap. An insertion touches a
  // block when it goes in after one of the block's own lines; after a blank
  // line it starts a block of its own.
  const touches = (range: { start: number; end: number }) =>
    change.last >= change.first
      ? change.first <= range.end && change.last >= range.start
      : change.first > range.start && change.first <= range.end;
  const blocks = ranges.flatMap((range, i) => (range && touches(range) ? [i] : []));
  if (blocks.length > 0) return { blocks };

  const before = ranges.findIndex((range) => range && range.start >= change.first);
  return { before: before === -1 ? starts.length : before };
}
