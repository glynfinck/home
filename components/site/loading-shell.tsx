import { Skeleton } from "@/components/ui/skeleton";
import { CommandLine } from "@/components/site/command-line";
import { BREAKPOINTS } from "@/lib/charts/geometry";
import { ABOUT_COMMAND } from "@/lib/commands";
import { cn } from "@/lib/utils";

/**
 * The shapes a public page falls back to while its data resolves.
 *
 * Most of these are fallbacks for `<Suspense>` boundaries written inside pages,
 * not for `loading.tsx` files, and that is a constraint rather than a
 * preference. A route-level loading file opens the response stream before the
 * page body runs, which commits HTTP 200 — so every route beneath it that calls
 * `notFound()` starts answering unknown slugs with a soft 404. It applies to a
 * loading file *above* the route too: one at `app/(site)/blog/` covers
 * `blog/[slug]` and `blog/tag/[tag]` as well. Every content tree here has a
 * `notFound()` route in it, so the boundaries live in the pages instead. About
 * is the exception, having no slug beneath it.
 *
 * The page's header (its `$` command, title and description) sits outside the
 * boundary and paints at once, so a fallback is only ever the content below
 * it, drawn in the content's own shape: each block mirrors the component it
 * stands in for — its container, padding, line heights and gaps — because a
 * fallback that does not is a layout shift waiting to happen. Where a
 * measurement is load-bearing it is imported rather than copied: figure
 * heights come from `BREAKPOINTS`, the same constants the server renders the
 * SVG at.
 *
 * Each fallback is one `role="status"` region, so a screen reader hears
 * "Loading" once rather than once per bar.
 */

function Loading({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" aria-label="Loading" className={className}>
      {children}
    </div>
  );
}

/**
 * A paragraph of the right height with a ragged last line.
 *
 * Uniform-width bars read as a table, not prose; the short final line is what
 * makes the block scan as text at a glance.
 */
export function ParagraphSkeleton({
  lines = 4,
  className,
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2.5", className)}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          className={cn("h-4", i === lines - 1 ? "w-5/12" : "w-full")}
        />
      ))}
    </div>
  );
}

/**
 * Stands in for a figure at exactly the height it will occupy.
 *
 * The wide value is the one that matters: it is what the article column shows
 * above `sm`, and getting it wrong pushes every paragraph below the figure.
 */
export function FigureSkeleton() {
  return (
    <div className="my-8 rounded-lg border border-border/60 bg-card/40 p-4">
      <Skeleton className="h-3.5 w-48" />
      <Skeleton
        className="mt-4 w-full"
        style={{ height: BREAKPOINTS.wide.height }}
      />
      <Skeleton className="mt-3 h-3 w-2/3" />
    </div>
  );
}

/**
 * The prose column, for the boundary around `<Mdx>` on a post, project or
 * paper. Starts flush with the article's top border: the header above it has
 * already painted from the row, so a title here would be the second on screen.
 */
export function ArticleBodySkeleton() {
  return (
    <Loading className="space-y-8">
      <Skeleton className="h-6 w-2/5" />
      <ParagraphSkeleton lines={5} />
      <ParagraphSkeleton lines={3} />
      <FigureSkeleton />
      <ParagraphSkeleton lines={4} />
    </Loading>
  );
}

/** Bars in rows of the text's own line height. */
export function Lines({ widths, row, bar }: { widths: string[]; row: string; bar: string }) {
  return widths.map((width, i) => (
    <span key={i} className={cn("flex items-center", row)}>
      <Skeleton className={cn(bar, width)} />
    </span>
  ));
}

/** A whole post or paper: the contents rail, the date, title and summary, then the body. */
export function ArticleSkeleton() {
  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-16">
      <div className="lg:grid lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-x-8 xl:grid-cols-[10rem_minmax(0,1fr)_11rem]">
        <div className="hidden space-y-3 pt-1 lg:block">
          {["w-16", "w-28", "w-24", "w-32", "w-20", "w-28"].map((width, i) => (
            <Skeleton key={i} className={cn("h-3", width)} />
          ))}
        </div>
        <div className="min-w-0">
          <Lines widths={["w-40"]} row="h-4" bar="h-3" />
          <div className="mt-3">
            <Lines widths={["w-full", "w-3/5"]} row="h-10 sm:h-11" bar="h-7" />
          </div>
          <div className="mt-4">
            <Lines widths={["w-full", "w-full", "w-2/5"]} row="h-7" bar="h-4" />
          </div>
          <div className="mt-5 space-y-2">
            <TagRowSkeleton chips={["w-14", "w-20", "w-16"]} />
            <TagRowSkeleton chips={["w-16", "w-12"]} />
          </div>
          <div className="mt-10 border-t border-border/60 pt-10">
            <ArticleBodySkeleton />
          </div>
        </div>
      </div>
    </div>
  );
}

/** A whole project: title and summary, the image, then the write-up with its facts beside it. */
export function ProjectSkeleton() {
  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-16">
      <Lines widths={["w-3/5"]} row="h-9 sm:h-10" bar="h-7" />
      <div className="mt-3 max-w-2xl">
        <Lines widths={["w-full", "w-4/5"]} row="h-[1.828rem]" bar="h-4" />
      </div>
      <Skeleton className="mt-10 aspect-video rounded-lg" />
      <div className="mt-10 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_220px] lg:gap-12">
        <div className="space-y-6 rounded-lg border border-border/60 bg-card/40 p-5 lg:order-last">
          {[["w-16", "w-20", "w-14", "w-24"], ["w-20", "w-16"], ["w-24"]].map((chips, i) => (
            <div key={i}>
              <Lines widths={["w-14"]} row="h-4" bar="h-2.5" />
              <div className="mt-3 flex flex-wrap gap-1.5">
                {chips.map((width, j) => (
                  <Skeleton key={j} className={cn("h-5 rounded-full", width)} />
                ))}
              </div>
            </div>
          ))}
        </div>
        <ArticleBodySkeleton />
      </div>
    </div>
  );
}

/** One `TagRow`: the mono label in its fixed gutter, then pill chips. */
function TagRowSkeleton({ chips }: { chips: string[] }) {
  return (
    <div className="flex items-start gap-2">
      <span className="flex h-5 w-12 shrink-0 items-center">
        <Skeleton className="h-2.5 w-9" />
      </span>
      <div className="flex min-w-0 flex-wrap gap-1.5">
        {chips.map((width, i) => (
          <Skeleton key={i} className={cn("h-5 rounded-full", width)} />
        ))}
      </div>
    </div>
  );
}

/**
 * The blog index under its header: the tag filter, then the dated log grouped
 * by year. Mirrors `TagFilter` and `PostLog` — the year rule, the date gutter
 * and the title over a two-line excerpt.
 */
export function PostListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <Loading>
      <div className="mt-6 space-y-2">
        <TagRowSkeleton
          chips={["w-12", "w-14", "w-20", "w-24", "w-16", "w-14", "w-20", "w-10", "w-16", "w-20", "w-14", "w-12"]}
        />
        <TagRowSkeleton chips={["w-16", "w-12", "w-20", "w-14", "w-20", "w-16", "w-14"]} />
      </div>
      <div className="mt-10">
        <div className="border-b border-border/60 pb-2">
          <Skeleton className="h-4 w-10" />
        </div>
        <div className="divide-y divide-border/60">
          {Array.from({ length: rows }, (_, i) => (
            <div
              key={i}
              className="grid grid-cols-[3.75rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-4"
            >
              <Skeleton className="h-3 w-11" />
              <span className="flex h-6 items-center">
                <Skeleton className={cn("h-4", i % 2 ? "w-1/2" : "w-2/3")} />
              </span>
              <Skeleton className="h-3 w-10" />
              <div className="col-start-2 max-w-3xl">
                <span className="flex h-5 items-center">
                  <Skeleton className="h-3.5 w-full" />
                </span>
                <span className="flex h-5 items-center">
                  <Skeleton className="h-3.5 w-3/5" />
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Loading>
  );
}

/**
 * Research cards: the date line, title, abstract and the topic chips beside
 * the PDF button. Mirrors `ResearchCard`.
 */
export function ResearchGridSkeleton({ cards = 2 }: { cards?: number }) {
  return (
    <Loading className="mt-10 grid gap-4 sm:grid-cols-2">
      {Array.from({ length: cards }, (_, i) => (
        <div
          key={i}
          className="flex flex-col rounded-lg border border-border/60 bg-card/40 p-6"
        >
          <div className="flex h-4 items-center gap-2">
            <Skeleton className="size-3.5" />
            <Skeleton className="h-3 w-24" />
          </div>
          <div className="mt-3">
            <span className="flex h-6 items-center">
              <Skeleton className="h-4 w-full" />
            </span>
            <span className="flex h-6 items-center">
              <Skeleton className="h-4 w-1/2" />
            </span>
          </div>
          {/* The headline numbers, in the `Highlights` strip's own chrome. */}
          <div className="@container mt-4">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border/60 bg-border/60 @sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, j) => (
              <div key={j} className="flex flex-col justify-between gap-1 bg-background px-3 py-2.5">
                {/* The label wraps to two lines in the four-across strip. */}
                <div className="grid h-[0.78125rem] content-center gap-1 @sm:h-[1.5625rem]">
                  <Skeleton className="h-2 w-4/5" />
                  <Skeleton className="hidden h-2 w-1/2 @sm:block" />
                </div>
                <span className="flex h-6 items-center">
                  <Skeleton className="h-4 w-12" />
                </span>
              </div>
            ))}
          </div>
          </div>
          <div className="mt-4">
            <span className="flex h-[1.4375rem] items-center">
              <Skeleton className="h-3.5 w-full" />
            </span>
            <span className="flex h-[1.4375rem] items-center">
              <Skeleton className="h-3.5 w-2/3" />
            </span>
          </div>
          <div className="mt-auto flex items-end justify-between gap-3 pt-4">
            <div className="flex min-w-0 flex-wrap gap-1.5">
              {["w-12", "w-16", "w-24", "w-24", "w-28"].map((width, j) => (
                <Skeleton key={j} className={cn("h-5 rounded-full", width)} />
              ))}
            </div>
            <Skeleton className="h-7 w-16 shrink-0" />
          </div>
        </div>
      ))}
    </Loading>
  );
}

/**
 * Project cards: the 8:3 cover, title and year, summary, then the topic and
 * stack rows. Mirrors `ProjectCard`.
 */
export function ProjectGridSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <Loading className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: cards }, (_, i) => (
        <div
          key={i}
          className="flex flex-col overflow-hidden rounded-lg border border-border/60 bg-card/40"
        >
          <Skeleton className="aspect-[8/3] w-full rounded-none border-b border-border/60" />
          <div className="flex flex-1 flex-col p-6 pt-5">
            <div className="flex h-6 items-center justify-between gap-3">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-9" />
            </div>
            <div className="mt-2 flex-1">
              {["w-full", "w-full", "w-full", "w-full", "w-1/2"].map((width, j) => (
                // Five lines in the narrow three-across cards, four below `lg`.
                <span
                  key={j}
                  className={cn("flex h-[1.4375rem] items-center", j === 3 && "hidden lg:flex")}
                >
                  <Skeleton className={cn("h-3.5", width)} />
                </span>
              ))}
            </div>
            <div className="mt-4 space-y-2">
              <TagRowSkeleton chips={["w-14", "w-16"]} />
              <TagRowSkeleton chips={["w-16", "w-12", "w-20", "w-14", "w-16", "w-12"]} />
            </div>
          </div>
        </div>
      ))}
    </Loading>
  );
}

/**
 * The About page while its profile loads: the name, headline and contact line,
 * then the `whoami` facts and the path in the rail, and the story beside them.
 * The `$ whoami` line is the page's own, in the place the page draws it.
 */
export function AboutSkeleton() {
  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-16">
      <header>
        <Skeleton className="h-9 w-56" />
        <span className="mt-1 flex h-7 items-center">
          <Skeleton className="h-5 w-80 max-w-full" />
        </span>
        <div className="mt-4 flex h-5 flex-wrap items-center gap-4">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-40" />
        </div>
      </header>

      <div className="mt-8 border-t border-border/60 pt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-x-14">
        <aside className="grid gap-8 sm:grid-cols-2 sm:gap-10 lg:col-start-2 lg:row-start-1 lg:grid-cols-1 lg:content-start">
          <div className="text-sm">
            <CommandLine
              command={ABOUT_COMMAND}
              mode="loading"
              className="text-sm text-foreground"
            />
            <dl className="mt-3 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
              {/* name, role (over three lines), based, from, studied, writes */}
              {[["w-2/3"], ["w-full", "w-full", "w-1/3"], ["w-3/4"], ["w-2/3"], ["w-full"], ["w-full", "w-1/3"]].map((lines, i) => (
                <div key={i} className="contents">
                  <dt className="flex h-5 items-center">
                    <Skeleton className="h-3 w-12" />
                  </dt>
                  <dd>
                    {lines.map((width, j) => (
                      <span key={j} className="flex h-5 items-center">
                        <Skeleton className={cn("h-3.5", width)} />
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <ol className="space-y-4 border-l border-border pl-5">
            {[3, 2, 3, 2].map((lines, i) => (
              <li key={i}>
                <span className="flex h-4 items-center">
                  <Skeleton className="h-2.5 w-16" />
                </span>
                <div className="mt-1.5">
                  {Array.from({ length: lines }, (_, j) => (
                    <span key={j} className="flex h-5 items-center">
                      <Skeleton className={cn("h-3.5", j === lines - 1 ? "w-1/2" : "w-full")} />
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </aside>

        <div className="mt-8 max-w-3xl border-t border-border/60 pt-8 lg:col-start-1 lg:row-start-1 lg:mt-0 lg:border-t-0 lg:pt-0">
          <div className="space-y-6">
            <ParagraphSkeleton lines={2} />
            <ParagraphSkeleton lines={3} />
            <ParagraphSkeleton lines={5} />
            <ParagraphSkeleton lines={2} />
          </div>
          <div className="mt-8 flex flex-wrap gap-2">
            {["w-20", "w-22", "w-12", "w-18"].map((width, i) => (
              <Skeleton key={i} className={cn("h-7", width)} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
