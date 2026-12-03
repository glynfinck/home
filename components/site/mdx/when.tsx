import { whenId } from "@/lib/about-timeline";

/**
 * `<When at="2023" title="Moved to London" />` in the About text marks where
 * that part of the story starts. The timeline beside the text follows these
 * markers as the reader scrolls (see `components/site/about-scroll.tsx`).
 * On a laptop the marker is invisible; on a phone, where the timeline is not
 * beside the text, it shows the date and title on the rail at the left.
 *
 * Server-safe (no hooks, no icons), so the admin preview can use it as is.
 */
export function When({ at, title }: { at: string; title?: string }) {
  return (
    <span
      id={whenId(at)}
      data-when={at}
      data-title={title ?? ""}
      className="about-when not-prose relative mt-12 mb-2 flex scroll-mt-28 items-baseline gap-2.5 font-mono text-xs text-muted-foreground first:mt-0 data-[state=now]:text-brand lg:data-[state=now]:text-muted-foreground lg:m-0 lg:block lg:h-0 lg:scroll-mt-24"
    >
      <span className="lg:sr-only">{at}</span>
      {title ? (
        <span className="font-sans text-[0.8rem] lg:sr-only">{title}</span>
      ) : null}
    </span>
  );
}
