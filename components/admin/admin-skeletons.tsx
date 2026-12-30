import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { ADMIN_PAGES, type AdminPageInfo } from "@/components/admin/admin-pages";
import { ProseSkeleton, TextLines } from "@/components/admin/prose-skeleton";
import { Card, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * What each admin page shows while its data loads, one per route's
 * `loading.tsx`.
 *
 * Every list page opens with its real header, drawn by the same
 * `AdminPageHeader` the page uses with `loading` set: the `#` command types
 * out and keeps its caret blinking until the data lands, and the title is
 * already the right one. Below it, each skeleton mirrors the component it
 * stands in for — same container width, card chrome, row padding and gaps —
 * so the swap changes what is inside the boxes, not where they are. The
 * editors have no header; theirs mirror the editor bar and panes instead.
 *
 * The header's command line is the one `role="status"` region in a shell
 * (editors carry a hidden one in their bar), so a screen reader hears
 * "Loading" once rather than once per bar.
 */

/**
 * A `size="sm"` button with an icon and a word or two ("New post"): 28px
 * tall. `className` sets the width of a longer or shorter label.
 */
function ButtonSkeleton({ className }: { className?: string }) {
  return <Skeleton className={cn("h-7 w-25", className)} />;
}


/** The loading header for a page in `ADMIN_PAGES`. */
export function AdminHeaderSkeleton({
  page,
  action = false,
  className,
}: {
  page: AdminPageInfo;
  /**
   * The page has a primary button on the right ("New post"); a string sets
   * its width for a longer label.
   */
  action?: boolean | string;
  className?: string;
}) {
  return (
    <AdminPageHeader
      {...page}
      loading
      actions={
        action ? <ButtonSkeleton className={typeof action === "string" ? action : undefined} /> : undefined
      }
      className={className}
    />
  );
}

/** A card with the uppercase mono header strip every admin panel uses. */
function PanelSkeleton({
  className,
  children,
  hint = true,
}: {
  className?: string;
  children: React.ReactNode;
  hint?: boolean;
}) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border border-border/70 bg-card",
        className,
      )}
    >
      <div className="flex h-[37px] items-center justify-between gap-3 border-b border-border/70 px-4">
        <Skeleton className="h-3 w-32" />
        {hint ? <Skeleton className="hidden h-3 w-20 sm:block" /> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * `AdminList` while it loads: the brand summary line over its rule, then
 * hairline rows of status chip, title, mono meta and the right-hand numbers.
 * On a phone the chip moves to the corner and the numbers drop under the
 * meta, as the real rows do.
 */
export function AdminListSkeleton({
  rows = 6,
  lead = false,
  hint = true,
}: {
  rows?: number;
  /** Rows open with a thumbnail (projects) or a graph dot on its line (experience). */
  lead?: boolean | "dot";
  hint?: boolean;
}) {
  const titles = ["w-3/5", "w-2/5", "w-1/2", "w-3/4", "w-2/5", "w-1/2"];
  return (
    <section>
      <div className="flex h-[25px] items-start justify-between gap-3 border-b border-border/60">
        <Skeleton className="mt-1 h-3 w-36" />
        {hint ? <Skeleton className="mt-1 hidden h-3 w-24 sm:block" /> : null}
      </div>
      <div className="divide-y divide-border/60">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="relative flex gap-3 py-4 sm:items-center sm:gap-4">
            <span className="absolute top-4 right-0 sm:static sm:w-24 sm:shrink-0">
              <Skeleton className="h-5 w-[4.5rem] rounded-full" />
            </span>
            {lead === "dot" ? (
              <span className="relative -mt-4 -mb-[17px] w-10 shrink-0 self-stretch [--middle:27px] sm:[--middle:calc(50%-0.5px)]">
                <span aria-hidden className="absolute inset-y-0 left-1 w-0.5 bg-muted" />
                <span
                  aria-hidden
                  className="absolute top-(--middle) left-[5px] size-2.5 -translate-1/2 rounded-full bg-muted ring-[3px] ring-background"
                />
              </span>
            ) : lead ? (
              <Skeleton className="h-10 w-16 shrink-0 sm:h-11 sm:w-20" />
            ) : null}
            <span className="min-w-0 flex-1 pr-24 sm:pr-0">
              <span className="flex h-[22px] items-center">
                <Skeleton className={cn("h-4", titles[i % titles.length])} />
              </span>
              <span className="mt-1 flex h-4 items-center gap-3">
                <Skeleton className="h-2.5 w-32" />
                <Skeleton className="h-2.5 w-20" />
              </span>
              <span className="mt-1.5 flex h-4 items-center sm:hidden">
                <Skeleton className="h-2.5 w-16" />
              </span>
            </span>
            <Skeleton className="hidden h-3 w-16 shrink-0 sm:block" />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Posts, projects, research, datasets and charts: header, button, list. */
export function ListPageSkeleton({
  page,
  rows,
  lead,
  hint,
  action = true,
}: {
  page: AdminPageInfo;
  rows?: number;
  lead?: boolean | "dot";
  hint?: boolean;
  /** The width of the "New …" button, for a label longer than "New post". */
  action?: true | string;
}) {
  return (
    <div className="space-y-6">
      <AdminHeaderSkeleton page={page} action={action} />
      <AdminListSkeleton rows={rows} lead={lead} hint={hint} />
    </div>
  );
}

/**
 * A card's title strip, inside the real `CardHeader`, so the card's padding,
 * gap and rule come from the component the page uses.
 */
function CardHeaderSkeleton({ width = "w-36" }: { width?: string }) {
  return (
    <CardHeader className="border-b">
      <TextLines widths={[width]} row="h-[1.375rem]" bar="h-3.5" />
    </CardHeader>
  );
}

/** Ranked rows with a meter under each title, as in "Most read posts". */
function RankRowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border/60">
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-(--card-spacing) py-2.5"
        >
          <div className="min-w-0">
            <TextLines widths={[i % 2 ? "w-1/2" : "w-3/4"]} row="h-5" bar="h-3.5" />
            <Skeleton className="mt-1.5 h-1 w-full rounded-full" />
          </div>
          <Skeleton className="h-3.5 w-6" />
        </div>
      ))}
    </div>
  );
}

/**
 * The overview: four stat tiles, the downloads chart beside where they came
 * from, the two rankings, then recent downloads and comments. Every panel is
 * the real `Card`, so its padding, gap and ring match the page's.
 */
export function OverviewSkeleton() {
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <AdminHeaderSkeleton page={ADMIN_PAGES.overview} />
        <TextLines widths={["w-24"]} row="h-4" bar="h-2.5" />
      </div>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[true, true, false, false].map((trend, i) => (
          <Card key={i} className="gap-3">
            <div className="px-(--card-spacing)">
              <TextLines widths={["w-28"]} row="h-4" bar="h-2.5" />
              <div className="mt-2">
                <TextLines widths={["w-12"]} row="h-9" bar="h-7" />
              </div>
            </div>
            {/* The download tiles draw a 28px sparkline. */}
            {trend ? (
              <div className="px-(--card-spacing)">
                <Skeleton className="h-7 w-full" />
              </div>
            ) : null}
            <div className="mt-auto flex items-center justify-between gap-2 px-(--card-spacing)">
              <TextLines widths={["w-20"]} row="h-4" bar="h-2.5" />
              {trend ? <Skeleton className="h-[1.1875rem] w-16 rounded-full" /> : null}
            </div>
          </Card>
        ))}
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeaderSkeleton width="w-24" />
          <div className="px-(--card-spacing)">
            <Skeleton className="h-63.5 w-full" />
          </div>
        </Card>
        <Card>
          <CardHeaderSkeleton width="w-24" />
          <div className="divide-y divide-border/60">
            {["w-full", "w-2/3", "w-1/3"].map((width, i) => (
              <div
                key={i}
                className="grid h-9 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-(--card-spacing)"
              >
                <Skeleton className="h-2.5 w-12" />
                <Skeleton className={cn("h-1 rounded-full", width)} />
                <Skeleton className="h-3.5 w-3" />
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeaderSkeleton width="w-44" />
          <RankRowsSkeleton />
        </Card>
        <Card>
          <CardHeaderSkeleton />
          <RankRowsSkeleton />
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeaderSkeleton width="w-40" />
        <div className="divide-y divide-border/60">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex h-10 items-center gap-6 px-(--card-spacing)">
              <Skeleton className={cn("h-3.5", i % 2 ? "w-40" : "w-56")} />
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="ml-auto h-3 w-20" />
            </div>
          ))}
        </div>
      </Card>

      <Card className="mt-4">
        <CardHeaderSkeleton width="w-40" />
        <div className="divide-y divide-border/60">
          {Array.from({ length: 2 }, (_, i) => (
            <div key={i} className="px-(--card-spacing) py-3">
              <TextLines widths={["w-1/2"]} row="h-5" bar="h-3.5" />
              <div className="mt-1">
                <TextLines widths={["w-4/5"]} row="h-5" bar="h-3.5" />
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/** The strip of four numbers both Analytics pages open with. */
function KpiStripSkeleton() {
  return (
    <section className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border/70 bg-border/70 lg:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="grid gap-1 bg-card px-4 py-3.5">
          <TextLines widths={["w-20"]} row="h-[0.9375rem]" bar="h-2" />
          <TextLines widths={["w-10"]} row="h-8 sm:h-9" bar="h-6 sm:h-7" />
          <TextLines widths={["w-24"]} row="h-4" bar="h-2.5" />
        </div>
      ))}
    </section>
  );
}

function RankCardSkeleton({ className, rows = 4 }: { className?: string; rows?: number }) {
  return (
    <PanelSkeleton className={className}>
      <div className="divide-y divide-border/50">
        {Array.from({ length: rows }, (_, j) => (
          <div key={j} className="flex h-10 items-center justify-between gap-3 px-4 md:h-9">
            <Skeleton className={cn("h-3.5", j % 2 ? "w-1/3" : "w-1/2")} />
            <Skeleton className="h-3 w-10" />
          </div>
        ))}
      </div>
    </PanelSkeleton>
  );
}

const Announce = () => (
  <span role="status" className="sr-only">
    Loading
  </span>
);

/** The list of visits, while another page of it loads. */
export function VisitsListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="mt-10">
      <div className="flex h-[1.5625rem] items-start border-b border-border/60">
        <Skeleton className="mt-0.5 h-3 w-20" />
      </div>
      <div className="divide-y divide-border/60">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 py-3.5 sm:gap-x-6">
            <TextLines widths={["w-32"]} row="h-5" bar="h-3.5" />
            <TextLines widths={["w-28"]} row="h-5" bar="h-2.5" />
            <div className="max-sm:col-span-2">
              <TextLines widths={[i % 2 ? "w-1/2" : "w-3/4"]} row="h-5" bar="h-2.5" />
            </div>
            <TextLines widths={["w-28"]} row="h-5" bar="h-2.5" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Analytics below its toolbar: the KPI strip, the chart, six rankings side by
 * side and the list of visits. Shown by the route's loading state, and on its
 * own when you switch the range, where the header above stays put and this
 * region announces itself.
 */
export function AnalyticsBodySkeleton({ announce = true }: { announce?: boolean }) {
  return (
    <>
      {announce ? <Announce /> : null}
      <KpiStripSkeleton />

      <section className="mt-4 rounded-xl border border-border/70 bg-card p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <TextLines widths={["w-28"]} row="h-[1.0625rem]" bar="h-2.5" />
          <TextLines widths={["w-48"]} row="h-[1.0625rem]" bar="h-2.5" />
        </div>
        <Skeleton className="h-40 w-full" />
        <div className="mt-2 flex h-[1.0625rem] items-center justify-between">
          <Skeleton className="h-2.5 w-8" />
          <Skeleton className="h-2.5 w-28" />
          <Skeleton className="h-2.5 w-8" />
        </div>
      </section>

      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <RankCardSkeleton key={i} rows={i < 3 ? 5 : 2} className={i < 4 ? "max-md:col-span-2" : undefined} />
        ))}
      </div>

      <VisitsListSkeleton />
    </>
  );
}

/** The conversations, while others load. */
export function ConversationsSkeleton() {
  return (
    <div className="mt-4 grid gap-4">
      {[2, 1, 1].map((questions, i) => (
        <section
          key={i}
          className="overflow-hidden rounded-xl border border-border/70 bg-card lg:grid lg:grid-cols-[minmax(0,1fr)_17rem]"
        >
          <div className="grid content-start gap-1.5 border-b border-border/70 px-4 py-3 lg:order-last lg:border-b-0 lg:border-l lg:py-4">
            <TextLines widths={["w-28"]} row="h-5" bar="h-3.5" />
            <TextLines widths={["w-3/4", "w-2/3"]} row="h-5" bar="h-2.5" />
          </div>
          <div className="divide-y divide-border/50">
            {Array.from({ length: questions }, (_, j) => (
              <div key={j} className="grid gap-1.5 px-4 py-3 lg:py-4">
                <TextLines widths={["w-1/2"]} row="h-6" bar="h-4" />
                <TextLines widths={["w-full", "w-2/3"]} row="h-[1.42rem]" bar="h-3" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Questions below its toolbar: the KPI strip, three rankings, then a card for each conversation. */
export function QuestionsBodySkeleton({ announce = true }: { announce?: boolean }) {
  return (
    <>
      {announce ? <Announce /> : null}
      <KpiStripSkeleton />
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <RankCardSkeleton key={i} />
        ))}
      </div>
      <Skeleton className="mt-8 h-8 w-full sm:w-80" />
      <ConversationsSkeleton />
    </>
  );
}

/** The three-way segmented control comments and settings open with. */
function SegmentedSkeleton() {
  return <Skeleton className="h-8 w-full" />;
}

/** Comments: the filter, then one card per post with its threads. */
export function CommentsSkeleton() {
  return (
    <div>
      <AdminHeaderSkeleton page={ADMIN_PAGES.comments} />
      <div className="mt-6">
        <SegmentedSkeleton />
        <div className="mt-5 grid gap-4">
          {[2, 1].map((threads, i) => (
            <PanelSkeleton key={i}>
              <div className="divide-y divide-border/50">
                {Array.from({ length: threads }, (_, j) => (
                  <div key={j} className="flex gap-3 px-4 py-3">
                    <Skeleton className="mt-0.5 size-7 shrink-0 rounded-full" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <Skeleton className="h-3.5 w-40" />
                      <Skeleton className="h-3.5 w-full" />
                      <Skeleton className="h-3.5 w-2/3" />
                    </div>
                  </div>
                ))}
              </div>
            </PanelSkeleton>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A labelled input, the unit every admin form is built from. */
function FieldSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <TextLines widths={["w-24"]} row="h-4.5" bar="h-2.5" />
      <Skeleton className="h-8 w-full" />
    </div>
  );
}

/**
 * Share links: the new-link form (who it's for and the code side by side,
 * then where it goes with the page picker, then the button), then the list
 * of links.
 */
export function LinksSkeleton() {
  return (
    <div>
      <AdminHeaderSkeleton page={ADMIN_PAGES.links} />
      <div className="mt-6 grid gap-5">
        <section className="grid gap-4 rounded-xl border border-border/70 bg-card p-4 sm:p-5">
          <TextLines widths={["w-16"]} row="h-[1.0625rem]" bar="h-2.5" />
          <div className="grid gap-3 sm:grid-cols-2">
            <FieldSkeleton />
            <FieldSkeleton />
          </div>
          <div className="grid gap-1.5">
            <TextLines widths={["w-14"]} row="h-4.5" bar="h-2.5" />
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          </div>
          <ButtonSkeleton />
        </section>
        <PanelSkeleton>
          <div className="divide-y divide-border/50">
            {Array.from({ length: 2 }, (_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-56 max-w-full" />
                </div>
                <Skeleton className="h-4 w-12" />
                <Skeleton className="size-8" />
              </div>
            ))}
          </div>
        </PanelSkeleton>
      </div>
    </div>
  );
}

/**
 * The media grid while the bucket lists: one card per file, image on top and
 * the name, details and copy buttons under it. The library uses this too, for
 * its own wait on the storage listing.
 */
export function MediaGridSkeleton({ cards = 8 }: { cards?: number }) {
  return (
    <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-lg border">
          <Skeleton className="h-32 w-full rounded-none border-b" />
          <div className="p-2.5">
            <TextLines widths={["w-4/5"]} row="h-4" bar="h-2.5" />
            <div className="mt-0.5">
              <TextLines widths={["w-3/5"]} row="h-4" bar="h-2" />
            </div>
            <div className="mt-1.5 flex gap-0.5">
              <Skeleton className="h-7 w-9" />
              <Skeleton className="h-7 w-9" />
              <Skeleton className="ml-auto h-7 w-9" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Media: header with its upload button and note, then the grid. */
export function MediaSkeleton() {
  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex items-end justify-between gap-3">
        <AdminHeaderSkeleton page={ADMIN_PAGES.media} />
        <ButtonSkeleton className="w-21" />
      </div>
      {/* The note under the header: two lines on a laptop, four on a phone. */}
      <div className="mt-1">
        <TextLines widths={["w-full", "w-full sm:w-2/5"]} row="h-5" bar="h-3" />
        <div className="sm:hidden">
          <TextLines widths={["w-full", "w-1/4"]} row="h-5" bar="h-3" />
        </div>
      </div>
      <MediaGridSkeleton />
    </div>
  );
}

/**
 * Tag icons: the "Add a logo" card (the name and other spellings beside the
 * drop zone and the mono switch, then the button), the count and filter, then
 * one row per logo: the light and dark tiles, name and aliases, then the mono
 * switch, Upload, Media and delete.
 */
export function KindsSkeleton() {
  return (
    <div>
      <AdminHeaderSkeleton page={ADMIN_PAGES.kinds} />
      <Card className="mt-6 gap-4 p-4 sm:p-5">
        <TextLines widths={["w-20"]} row="h-4" bar="h-2.5" />
        <div className="grid gap-5 md:grid-cols-2">
          <div className="grid content-start gap-4">
            <FieldSkeleton />
            <div className="grid gap-1.5">
              <FieldSkeleton />
              <TextLines widths={["w-3/4"]} row="h-4" bar="h-2.5" />
            </div>
          </div>
          <div className="grid content-start gap-3">
            <div className="grid gap-1.5">
              <TextLines widths={["w-10"]} row="h-4.5" bar="h-2.5" />
              <Skeleton className="h-32 w-full" />
            </div>
            <div className="flex h-[1.1875rem] items-center gap-2">
              <Skeleton className="h-[1.15rem] w-8 rounded-full" />
              <Skeleton className="h-3 w-40" />
            </div>
          </div>
        </div>
        <div className="flex justify-end">
          <Skeleton className="h-8 w-25" />
        </div>
      </Card>
      <div className="mt-8 flex items-center justify-between gap-3">
        <Skeleton className="h-2.5 w-16" />
        <Skeleton className="h-8 w-42" />
      </div>
      <Card className="mt-3 gap-0 divide-y divide-border/60 py-0">
        {Array.from({ length: 5 }, (_, i) => (
          <div
            key={i}
            className="grid gap-3 p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center"
          >
            <Skeleton className="h-10.5 w-20.5" />
            <div className="grid min-w-0 gap-1.5">
              <div className="flex h-5 items-center gap-2">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-2.5 w-10" />
              </div>
              <Skeleton className="h-8 w-full" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-[1.15rem] w-8 rounded-full" />
              <Skeleton className="h-3 w-9" />
              <Skeleton className="h-7 w-21" />
              <Skeleton className="h-7 w-19" />
              <Skeleton className="size-7" />
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}

/** Experience kinds: one row per kind, its name over its parts, then how many records use it. */
export function ExperienceKindsSkeleton() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminHeaderSkeleton page={ADMIN_PAGES.experienceKinds} action="w-54" />
      <section>
        <div className="flex h-[25px] items-start border-b border-border/60">
          <Skeleton className="mt-1 h-3 w-16" />
        </div>
        <div className="divide-y divide-border/60">
          {["w-1/3", "w-3/5", "w-3/5", "w-1/2", "w-2/5", "w-2/5", "w-1/4"].map((width, i) => (
            <div key={i} className="flex items-center gap-2 py-4 sm:gap-4">
              <div className="min-w-0 flex-1">
                <TextLines widths={["w-24"]} row="h-[22px]" bar="h-4" />
                <div className="mt-1">
                  <TextLines widths={[width]} row="h-5" bar="h-2.5" />
                </div>
                <div className="mt-1 sm:hidden">
                  <TextLines widths={["w-20"]} row="h-4" bar="h-2.5" />
                </div>
              </div>
              <Skeleton className="hidden h-3 w-16 shrink-0 sm:block" />
              <Skeleton className="size-7 shrink-0" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/** Settings: the About / Links / SEO switch, then the profile form. */
export function SettingsSkeleton() {
  return (
    <div>
      <AdminHeaderSkeleton page={ADMIN_PAGES.settings} />
      <div className="mt-6">
        <SegmentedSkeleton />
        <section className="mt-5 grid gap-5 rounded-xl border bg-card p-4 sm:p-6">
          <div className="space-y-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3.5 w-56" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldSkeleton />
            <FieldSkeleton />
          </div>
          <FieldSkeleton />
          <FieldSkeleton />
          <div className="grid gap-2">
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-16 w-full" />
          </div>
          <div className="grid gap-2">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-64 w-full" />
          </div>
        </section>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* editors                                                                  */
/* ------------------------------------------------------------------------ */

export type EditorShape =
  | "post"
  | "project"
  | "paper"
  | "experience"
  | "graph"
  | "dataset"
  | "chart"
  | "settings";

/**
 * What each editor's bar and tab row hold, so the skeleton's pieces sit where
 * the real ones will: the width of each tab's label (none for an editor on
 * one page), the header's buttons ("Preview page" and "Update post" for a
 * post, no page link for a dataset or a chart), the width of the save note,
 * and whether the first tab writes MDX and so has the writing tools beside
 * the tabs.
 */
const EDITOR_SHAPES: Record<
  EditorShape,
  { tabs?: string[]; view?: string; save: string; phoneSave: string; note: string; toolbar?: true }
> = {
  post: { tabs: ["w-9", "w-23"], view: "w-33", save: "w-38", phoneSave: "w-19", note: "w-11", toolbar: true },
  project: { tabs: ["w-8", "w-11", "w-14"], view: "w-28", save: "w-26", phoneSave: "w-16", note: "w-11" },
  paper: { tabs: ["w-9", "w-14", "w-24"], view: "w-28", save: "w-26", phoneSave: "w-16", note: "w-11" },
  experience: { save: "w-26", phoneSave: "w-16", note: "w-11" },
  graph: { view: "w-28", save: "w-26", phoneSave: "w-16", note: "w-11" },
  dataset: { tabs: ["w-8", "w-10"], save: "w-26", phoneSave: "w-16", note: "w-21" },
  chart: { tabs: ["w-8", "w-9", "w-8"], save: "w-26", phoneSave: "w-16", note: "w-11" },
  settings: { tabs: ["w-20", "w-9", "w-13", "w-9", "w-8"], view: "w-38", save: "w-30", phoneSave: "w-11", note: "w-11", toolbar: true },
};

/** A writing tool: a 28px button (32px on a phone) with its glyph. */
function ToolSkeleton() {
  return (
    <span className="grid size-8 shrink-0 place-items-center sm:size-7">
      <Skeleton className="size-3.5" />
    </span>
  );
}

function ToolDivider({ className }: { className?: string }) {
  return <span aria-hidden className={cn("mx-1 h-4 w-px shrink-0 bg-border", className)} />;
}

/**
 * The MDX writer's tools in the tab row: headings, marks, then Insert (first
 * on a phone), the word count and the Write / Split / Preview switch, in
 * `MdxToolbar`'s order and sizes.
 */
function ToolbarSkeleton() {
  return (
    <div className="flex h-11 w-full min-w-0 items-center border-t border-border/70 sm:h-10 xl:w-auto xl:flex-1 xl:border-t-0">
      <span aria-hidden className="mr-1 hidden h-5 w-px shrink-0 bg-border xl:block" />
      <div className="flex h-full min-w-0 flex-1 items-center gap-1 pr-1 pl-1 sm:gap-2 sm:pr-3 sm:pl-2">
        <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden">
          <ToolSkeleton />
          <ToolSkeleton />
          <ToolDivider />
          {Array.from({ length: 5 }, (_, i) => (
            <ToolSkeleton key={i} />
          ))}
          <ToolDivider className="max-sm:hidden" />
          <span className="flex h-8 w-22 shrink-0 items-center px-2 max-sm:order-first sm:h-7">
            <Skeleton className="h-3 w-full" />
          </span>
          <ToolDivider className="order-first sm:hidden" />
        </div>
        <Skeleton className="hidden h-3 w-40 md:block" />
        <Skeleton className="hidden h-8 w-43 lg:block" />
        <Skeleton className="h-8 w-31 lg:hidden" />
      </div>
    </div>
  );
}

/**
 * `EditorShell` while an editor loads, piece for piece: `EditorHeader`'s bar
 * (the address, then on a laptop the status chip, save note and buttons; on a
 * phone the save dot, the save button and the ⋯ menu), the tab row with the
 * writing tools when the first tab has them, then the first tab's panes. It
 * carries `data-editor-shell` too, so the admin bar is already hidden and
 * nothing jumps when the editor arrives.
 *
 * With `isNew` there is nothing to view or delete yet, so the bar has neither
 * a view button nor, on a laptop, the ⋯ menu.
 */
export function EditorSkeleton({ shape, isNew = false }: { shape: EditorShape; isNew?: boolean }) {
  const { view, save, phoneSave, note, toolbar, ...shaped } = EDITOR_SHAPES[shape];
  // A new dataset is one page. Its tabs come with its data.
  const tabs = isNew && shape === "dataset" ? undefined : shaped.tabs;
  const menu = !isNew && shape !== "settings" && shape !== "graph";
  return (
    <div data-editor-shell="" className="absolute inset-0 z-10 flex flex-col bg-background">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border/60 bg-background/80 pr-3 pl-4 max-[379px]:gap-1.5 max-[379px]:pl-3 sm:gap-3 sm:pr-4 sm:pl-6">
        <span role="status" className="sr-only">
          Loading
        </span>
        <div className="min-w-0 flex-1 sm:flex-initial">
          <Skeleton className="h-3.5 w-52 max-w-full sm:w-80" />
        </div>
        {shape === "graph" ? null : (
          <Skeleton className="hidden h-5 w-19 shrink-0 rounded-full sm:block" />
        )}
        <Skeleton className="size-2 shrink-0 rounded-full sm:hidden" />
        <Skeleton className={cn("hidden h-3 shrink-0 sm:block", isNew ? "w-21" : note)} />
        <span className="hidden flex-1 sm:block" />
        <Skeleton className="hidden h-8 w-30 shrink-0 lg:block" />
        {view && !isNew ? <Skeleton className={cn("hidden h-8 shrink-0 md:block", view)} /> : null}
        <Skeleton className={cn("h-9 shrink-0 sm:hidden", phoneSave)} />
        <Skeleton className={cn("hidden h-8 shrink-0 sm:block", save)} />
        <Skeleton className={cn("size-9 shrink-0", menu ? "lg:size-8" : "lg:hidden")} />
      </div>
      {tabs ? (
        <div
          className={cn(
            "flex shrink-0 flex-wrap items-stretch border-b border-border/70 bg-card/60",
            shape === "chart" && "lg:hidden",
          )}
        >
          {/* As tall as the real tab list: 32px on a phone, 40px from `sm`. */}
          <div className="flex h-8 w-full shrink-0 px-1 sm:h-10 sm:w-auto sm:px-2">
            {tabs.map((width, i) => (
              <span
                key={i}
                className="flex flex-1 items-center justify-center px-3 sm:flex-none sm:px-3.5"
              >
                <Skeleton className={cn("h-3", width)} />
              </span>
            ))}
          </div>
          {toolbar ? <ToolbarSkeleton /> : null}
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-card/40">
        <EditorPanes shape={shape} isNew={isNew} />
      </div>
    </div>
  );
}

/** A big serif title line, as each editor's title field draws it. */
function TitleSkeleton({ className }: { className?: string }) {
  return <Skeleton className={cn("h-8 w-3/5", className)} />;
}

/**
 * The MDX source: 13px mono at a 1.75 line height, in paragraphs with blank
 * lines between them, as a post's text area reads.
 */
const SOURCE_LINES = [
  "w-11/12", "w-1/3", "",
  "w-2/5", "",
  "w-11/12", "w-full", "w-10/12", "w-11/12", "w-1/4", "",
  "w-11/12", "w-full", "w-3/4", "w-full", "w-11/12", "w-1/3", "",
  "w-4", "w-2/3", "w-4", "",
  "w-full", "w-11/12", "w-full", "w-4/5", "w-full", "w-1/2",
];

function EditorPanes({ shape, isNew }: { shape: EditorShape; isNew: boolean }) {
  switch (shape) {
    case "post":
      // `MdxWriter` split in two, as a laptop opens it: the source pane with
      // the title and excerpt at its head, then the preview, each the full
      // height so the line between them runs from the tab row to the bottom.
      // A phone shows the source pane alone.
      return (
        <div className="grid min-h-0 flex-1 lg:grid-cols-2">
          <div className="min-h-0 overflow-hidden lg:border-r lg:border-border/70">
            <div className="px-4 pt-6 pb-2 sm:px-6">
              <TextLines widths={["w-4/5"]} row="h-[2.1875rem] sm:h-10" bar="h-7 sm:h-8" />
              <div className="mt-2 flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <TextLines widths={["w-full", "w-11/12", "w-2/5"]} row="h-6" bar="h-3" />
                </div>
                <Skeleton className="mt-1.5 h-2.5 w-12 shrink-0" />
              </div>
            </div>
            <div className="px-4 pt-4 sm:px-6">
              <TextLines widths={SOURCE_LINES} row="h-[1.4375rem]" bar="h-2.5" />
            </div>
          </div>
          <div className="hidden min-h-0 overflow-hidden bg-background px-4 py-5 sm:px-8 lg:block">
            <div className="mb-4 flex h-4 items-center">
              <Skeleton className="h-2.5 w-60" />
            </div>
            <TextLines widths={["w-3/4"]} row="h-9" bar="h-7" />
            <div className="mt-2 mb-6">
              <TextLines widths={["w-full", "w-full", "w-1/5"]} row="h-6" bar="h-3" />
            </div>
            {/* The same lines the preview shows until its first render. */}
            <ProseSkeleton />
          </div>
        </div>
      );
    case "project":
      // The form, with the live card preview in a rail on a laptop.
      return (
        <div className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_400px]">
          <aside className="border-b border-border/70 px-4 py-5 sm:px-6 lg:order-2 lg:border-b-0 lg:border-l">
            <Skeleton className="mb-3 h-3 w-40" />
            <div className="mx-auto max-w-[340px] overflow-hidden rounded-lg border border-border/60">
              <Skeleton className="aspect-[8/3] w-full rounded-none" />
              <div className="space-y-2 p-5">
                <Skeleton className="h-5 w-1/2" />
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-3/4" />
              </div>
            </div>
          </aside>
          <div className="grid content-start gap-5 px-4 py-5 sm:px-6 lg:order-1">
            <Skeleton className="h-3 w-12" />
            <TitleSkeleton className="w-2/5" />
            <Skeleton className="h-16 w-full" />
            <FieldSkeleton />
            <FieldSkeleton />
            <div className="grid gap-3 sm:grid-cols-2">
              <FieldSkeleton />
              <FieldSkeleton />
            </div>
          </div>
        </div>
      );
    case "paper":
      // The Paper tab: the title, the headline numbers in the site's strip
      // (four across, two by two on a phone), then the abstract and address.
      return (
        <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-10 sm:px-6">
          <TextLines
            widths={["w-full", "w-3/5"]}
            row="h-[2.0625rem] sm:h-[2.375rem]"
            bar="h-6 sm:h-7"
          />
          <div className="@container mt-4">
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border/60 bg-border/60 @sm:grid-cols-4">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="flex flex-col gap-1 bg-background px-3 py-2.5">
                  <TextLines widths={["w-20"]} row="h-3" bar="h-2" />
                  <TextLines widths={["w-14"]} row="h-6" bar="h-4" />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-5 mb-1.5 flex h-4 items-center">
            <Skeleton className="h-2.5 w-16" />
          </div>
          <Skeleton className="mb-5 h-48 w-full" />
          <FieldSkeleton />
        </div>
      );
    case "graph":
      // The graph's bar and rows, 52px each, with the panel beside them on a laptop.
      return (
        <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-h-0 min-w-0 flex-1 overflow-hidden bg-background">
            <div className="flex h-12 items-center gap-2 border-b border-border/70 px-4 sm:px-6">
              <Skeleton className="h-8 w-43" />
              <span className="flex-1" />
              <Skeleton className="mx-1.5 size-4" />
              <Skeleton className="mx-1.5 size-4" />
            </div>
            <div className="px-4 pt-4 sm:px-6 lg:hidden">
              <TextLines widths={["w-64"]} row="h-4" bar="h-2.5" />
            </div>
            <div className="relative px-2 py-4 sm:px-4">
              {["w-16", "w-24", "w-56", "w-20", "w-64", "w-52", "w-60", "w-48", "w-32", "w-24", "w-40", "w-28"].map(
                (width, i) => (
                  <div key={i} className="flex h-13 items-center gap-3 pr-2 pl-20">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <Skeleton className={cn("h-3.5 max-w-full", width)} />
                      <Skeleton className="h-2.5 w-14" />
                    </div>
                    <Skeleton className="h-3 w-14 shrink-0" />
                  </div>
                ),
              )}
            </div>
          </div>
          <div className="hidden space-y-8 border-l border-border/70 bg-background px-6 pt-6 lg:block">
            <div>
              <TextLines widths={["w-32", "w-full", "w-3/5", "w-full", "w-2/5"]} row="h-6" bar="h-2.5" />
            </div>
            <div>
              <TextLines widths={["w-14", "w-20", "w-24", "w-20", "w-32"]} row="h-7" bar="h-2.5" />
            </div>
          </div>
        </div>
      );
    case "experience":
      // The fields beside three rows of the graph; on a phone the rows come
      // first. A new record opens with "Start from".
      return (
        <div className="grid flex-1 lg:grid-cols-2">
          <aside className="border-b border-border/70 bg-background px-4 py-5 sm:px-6 lg:order-2 lg:border-b-0 lg:border-l">
            <Skeleton className="mb-3 h-3 w-64" />
            <div className="relative mx-auto max-w-2xl">
              <span aria-hidden className="absolute inset-y-0 left-2 w-0.5 bg-muted" />
              {["w-44", "w-56", "w-40"].map((width, i) => (
                <div key={i} className="relative flex min-h-14 items-center gap-3 py-1.5 pl-[70px]">
                  <span
                    aria-hidden
                    className="absolute top-[22px] left-[3px] size-3 rounded-full bg-muted ring-4 ring-background"
                  />
                  <span className="min-w-0 flex-1 space-y-2">
                    <Skeleton className={cn("h-4 max-w-full", width)} />
                    <Skeleton className="hidden h-3 w-4/5 md:block" />
                  </span>
                  <Skeleton className="h-3 w-14" />
                </div>
              ))}
            </div>
          </aside>
          <div className="grid content-start gap-5 px-4 py-5 sm:px-6 lg:order-1">
            {isNew ? (
              <div className="grid gap-3 border-b border-border/70 pb-5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            ) : null}
            <Skeleton className="h-3 w-20" />
            <TitleSkeleton className="h-7 w-1/2" />
            <FieldSkeleton />
            <div className="grid gap-3 sm:grid-cols-2">
              <FieldSkeleton />
              <FieldSkeleton />
              <FieldSkeleton />
              <FieldSkeleton />
              <FieldSkeleton />
              <FieldSkeleton />
            </div>
            <Skeleton className="mt-3 h-3 w-20" />
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="grid gap-1.5">
                <TextLines widths={["w-24"]} row="h-4.5" bar="h-2.5" />
                <Skeleton className="h-16 w-full" />
              </div>
            ))}
          </div>
        </div>
      );
    case "dataset":
      // Name and source, then the table with the details and versions in a
      // rail that, as in the editor, reaches the bottom on a laptop. A new one
      // has the details alone.
      return (
        <>
          <div className="border-b border-border/70 px-4 pt-6 pb-4 sm:px-6">
            <TitleSkeleton className="h-7 w-1/3" />
            <Skeleton className="mt-2 h-3 w-2/3" />
          </div>
          <div
            className={cn(
              "grid lg:flex-1",
              isNew ? "lg:grid-cols-2" : "lg:grid-cols-[minmax(0,1fr)_400px]",
            )}
          >
            <div className={cn("min-w-0 px-4 py-5 sm:px-6", isNew && "hidden")}>
              <Skeleton className="mb-3 h-3 w-48" />
              <div className="divide-y divide-border/60 rounded-lg border border-border/60">
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="grid grid-cols-4 gap-4 px-3 py-2.5">
                    {Array.from({ length: 4 }, (_, j) => (
                      <Skeleton key={j} className="h-3.5 w-3/4" />
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div
              className={cn(
                "grid content-start gap-4 px-4 py-5 sm:px-6",
                !isNew && "border-t border-border/70 lg:border-t-0 lg:border-l",
              )}
            >
              <Skeleton className="h-3 w-20" />
              <FieldSkeleton />
              <div className="grid gap-1.5">
                <TextLines widths={["w-20"]} row="h-4.5" bar="h-2.5" />
                <Skeleton className="h-16 w-full" />
              </div>
              <FieldSkeleton />
              {isNew ? null : (
                <>
                  <Skeleton className="mt-4 h-3 w-16" />
                  <Skeleton className="h-10 w-full" />
                </>
              )}
            </div>
            {isNew ? <div className="hidden border-l border-border/70 lg:block" /> : null}
          </div>
        </>
      );
    case "chart":
      // Datasets, the chart, and the spec: three panes on a laptop, the
      // chart alone on a phone.
      return (
        <div className="grid flex-1 lg:grid-cols-[260px_minmax(0,1fr)_340px]">
          <div className="hidden space-y-3 px-4 py-5 lg:block lg:border-r lg:border-border/70 sm:px-5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-8 w-32" />
          </div>
          <div className="flex min-w-0 flex-col gap-4 px-4 py-5 sm:px-6">
            <TitleSkeleton className="h-7 w-2/3" />
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-14 w-full" />
            <FieldSkeleton />
          </div>
          <div className="hidden space-y-4 px-4 py-5 lg:block lg:border-l lg:border-border/70 sm:px-5">
            <Skeleton className="h-3 w-36" />
            <Skeleton className="h-8 w-full" />
            <FieldSkeleton />
            <FieldSkeleton />
            <FieldSkeleton />
          </div>
        </div>
      );
  }
}

/**
 * The draft preview, laid out like the public post: the contents rail (from
 * lg), then the dashed banner, the header (date, serif title, excerpt in its
 * 29px lines, topic and stack rows), the inline contents box (below lg) and
 * prose in 28px lines.
 */
export function PreviewSkeleton() {
  return (
    <div className="lg:grid lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-x-8 xl:grid-cols-[10rem_minmax(0,1fr)_11rem]">
      <div className="hidden lg:block">
        <TextLines widths={["w-16"]} row="h-4" bar="h-2.5" />
        <div className="mt-4 space-y-1">
          {["w-24", "w-28", "w-20", "w-26", "w-22", "w-24"].map((width, i) => (
            <div
              key={i}
              className="flex h-7 items-center border-l border-border/60 pl-3"
            >
              <Skeleton className={cn("h-3", width)} />
            </div>
          ))}
        </div>
      </div>

      <div className="min-w-0">
        <div className="mb-8 flex items-center justify-between gap-3 rounded-lg border border-dashed border-brand/40 bg-brand/5 px-4 py-2">
          <span role="status" className="sr-only">
            Loading
          </span>
          <TextLines widths={["w-34"]} row="h-4" bar="h-2.5" />
          <TextLines widths={["w-23"]} row="h-4" bar="h-2.5" />
        </div>
        <TextLines widths={["w-40"]} row="h-4" bar="h-2.5" />
        <div className="mt-3">
          <TextLines
            widths={["w-4/5"]}
            row="h-[2.43rem] sm:h-[2.835rem]"
            bar="h-7 sm:h-8"
          />
          <div className="sm:hidden">
            <TextLines widths={["w-1/2"]} row="h-[2.43rem]" bar="h-7" />
          </div>
        </div>
        <div className="mt-4">
          <TextLines
            widths={["w-full", "w-full", "w-1/3"]}
            row="h-[1.828rem]"
            bar="h-3.5"
          />
        </div>
        <div className="mt-5 space-y-2">
          {[
            ["w-12", "w-14", "w-12", "w-20"],
            ["w-16", "w-14", "w-18"],
          ].map((chips, i) => (
            <div key={i} className="flex items-start gap-2">
              <div className="flex h-5 w-12 shrink-0 items-center">
                <Skeleton className="h-2.5 w-9" />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {chips.map((width, j) => (
                  <Skeleton key={j} className={cn("h-5 rounded-full", width)} />
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-10 border-t border-border/60 pt-10">
          <div className="mb-10 flex h-[2.625rem] items-center rounded-lg border border-border/60 bg-card/40 px-4 lg:hidden">
            <Skeleton className="h-2.5 w-16" />
          </div>
          <div className="space-y-6">
            {[2, 5, 4].map((lines, i) => (
              <TextLines
                key={i}
                widths={Array.from({ length: lines }, (_, j) =>
                  j === lines - 1 ? "w-5/12" : "w-full",
                )}
                row="h-7"
                bar="h-3.5"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
