/** What a text edit leaves behind: the new text and the selection after it. */
export type TextEdit = { value: string; selection: [number, number] };

/**
 * Replaces `value[from, to)` with `text`. With `block`, the text goes on
 * lines of its own, with a blank line before and after where the source
 * needs one. `select` is the range to select afterwards, counted within
 * `text`; it defaults to a caret just after the text.
 */
export function replaceRange(
  value: string,
  from: number,
  to: number,
  text: string,
  { block = false, select }: { block?: boolean; select?: [number, number] } = {},
): TextEdit {
  const before = value.slice(0, from);
  const after = value.slice(to);
  let lead = "";
  let trail = "";
  if (block) {
    lead = !before || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
    trail = !after || after.startsWith("\n") ? "\n" : "\n\n";
  }
  const offset = before.length + lead.length;
  const [start, end] = select ?? [text.length, text.length];
  return {
    value: before + lead + text + trail + after,
    selection: [offset + start, offset + end],
  };
}

/**
 * `left` + the selection (or `fallback` when nothing is selected) + `right`,
 * with the inner text selected so typing replaces it.
 */
export function wrapText(selected: string, left: string, right: string, fallback: string) {
  const inner = selected || fallback;
  return {
    text: `${left}${inner}${right}`,
    select: [left.length, left.length + inner.length] as [number, number],
  };
}

/** A Markdown link: the URL is selected when there is a label already. */
export function linkText(selected: string) {
  const label = selected || "link";
  const url = "https://";
  const text = `[${label}](${url})`;
  const select: [number, number] = selected
    ? [label.length + 3, label.length + 3 + url.length]
    : [1, 1 + label.length];
  return { text, select };
}

/** True when the character just typed at `pos - 1` is a `/` opening a line. */
export function isSlashCommand(previous: string, next: string, pos: number) {
  return (
    next.length === previous.length + 1 &&
    next[pos - 1] === "/" &&
    (pos === 1 || next[pos - 2] === "\n")
  );
}
