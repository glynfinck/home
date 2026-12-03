import { InlineMdx } from "@/lib/mdx";
import type { PlacedEntry } from "@/lib/about-timeline";

/**
 * The About timeline beside the story, oldest first. Server-rendered; the
 * scroll behaviour (rail fill, current entry, the dashed run into "next")
 * is added by `AboutScroll`, which finds these elements by data attribute.
 */
export function AboutTimeline({ entries }: { entries: PlacedEntry[] }) {
  return (
    <div className="font-mono">
      <div className="mb-3 flex items-baseline justify-between text-xs text-muted-foreground">
        <span>timeline</span>
        <span data-about-count className="tabular-nums" />
      </div>
      <ol data-about-tl className="relative pl-5">
        <span
          aria-hidden
          className="absolute top-2 bottom-2 left-[3px] w-px bg-border"
        />
        <span
          aria-hidden
          data-about-tl-fill
          className="absolute top-2 left-[2.5px] h-0 w-0.5 bg-brand transition-[height] duration-100 ease-linear motion-reduce:transition-none"
        />
        <span
          aria-hidden
          data-about-tl-dash
          className="about-dash absolute left-[2.5px] h-0 w-0.5 transition-[height] duration-700 motion-reduce:transition-none"
        />
        {entries.map((entry, i) => (
          <li
            key={`${entry.when}-${i}`}
            data-about-item
            data-anchor={entry.anchor}
            data-next={entry.next ? "" : undefined}
            className="about-item group relative"
          >
            <span aria-hidden className="about-dot" />
            {/* The whole row jumps to its part of the story (see
                AboutScroll); the date is the real link, since the text can
                hold links of its own and links can't nest. */}
            <div className="-ml-1.5 grid cursor-pointer grid-cols-[4.6rem_minmax(0,1fr)] gap-2.5 rounded-md px-1.5 py-1 text-[0.8rem] leading-snug transition-colors hover:bg-muted/60">
              <a
                href={`#${entry.anchor}`}
                data-about-jump
                className="about-item-when pt-px text-xs text-muted-foreground tabular-nums group-data-[state=now]:text-brand focus-visible:underline focus-visible:outline-none"
              >
                {entry.when}
                {entry.next ? (
                  <span className="block text-brand">next</span>
                ) : null}
              </a>
              <span className="about-item-what line-clamp-1 font-sans text-muted-foreground transition-colors">
                <InlineMdx source={entry.text} />
              </span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
