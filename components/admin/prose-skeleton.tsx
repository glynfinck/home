import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Lines of text: each bar centred in a box as tall as the text's line, so a
 * block of them is as tall as the text it stands in for. An empty width is a
 * blank line.
 */
export function TextLines({ widths, row, bar }: { widths: string[]; row: string; bar: string }) {
  return widths.map((width, i) => (
    <div key={i} className={cn("flex items-center", row)}>
      {width ? <Skeleton className={cn(bar, width)} /> : null}
    </div>
  ));
}

/** The preview's prose: 28px lines, a section heading, more paragraphs. */
const PROSE_LINES = ["w-full", "w-1/3", "", "", "w-full", "w-full", "w-11/12", "w-1/2", "", "w-full", "w-11/12", "w-full", "w-full", "w-2/5"];

/**
 * An article's body while the MDX preview renders it: a paragraph, a
 * section heading, then more paragraphs, at the article's own line height.
 * The editor's loading screen draws the same lines, so nothing moves when the
 * editor takes over from it and again when the text arrives.
 */
export function ProseSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={className}>
      <TextLines widths={PROSE_LINES.slice(0, 2)} row="h-7" bar="h-3.5" />
      <div className="mt-12 mb-6 flex h-9 items-center">
        <Skeleton className="h-6 w-1/2" />
      </div>
      <TextLines widths={PROSE_LINES.slice(4)} row="h-7" bar="h-3.5" />
    </div>
  );
}
