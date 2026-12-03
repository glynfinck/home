/**
 * `<When at="2023" />` in the About text marks where that part of the story
 * starts. The About timeline links each entry to the marker with the same
 * date, and lights it as the reader scrolls past. On a phone, where the
 * timeline is not beside the text, the marker shows the date inline.
 *
 * Server-safe (no hooks, no icons), so the admin preview can use it as is.
 */
export function whenId(at: string) {
  return `when-${at
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;
}

export function When({ at }: { at: string }) {
  return (
    <span
      id={whenId(at)}
      data-when={at}
      className="not-prose mt-10 block scroll-mt-24 font-mono text-xs text-muted-foreground first:mt-0 lg:mt-0 lg:h-0 lg:overflow-hidden"
    >
      <span className="lg:sr-only">{at}</span>
    </span>
  );
}
