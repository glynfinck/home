import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { ADMIN_PAGES, type AdminPageInfo } from "@/components/admin/admin-pages";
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

/** The size of a `size="sm"` button with an icon and a word or two. */
function ButtonSkeleton({ className }: { className?: string }) {
  return <Skeleton className={cn("h-8 w-28", className)} />;
}

/** The loading header for a page in `ADMIN_PAGES`. */
export function AdminHeaderSkeleton({
  page,
  action = false,
  className,
}: {
  page: AdminPageInfo;
  /** The page has a primary button on the right ("New post"). */
  action?: boolean;
  className?: string;
}) {
  return (
    <AdminPageHeader
      {...page}
      loading
      actions={action ? <ButtonSkeleton /> : undefined}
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
  /** Rows open with a thumbnail (projects). */
  lead?: boolean;
  hint?: boolean;
}) {
  const titles = ["w-3/5", "w-2/5", "w-1/2", "w-3/4", "w-2/5", "w-1/2"];
  return (
    <section>
      <div className="flex h-[26px] items-start justify-between gap-3 border-b border-border/60">
        <Skeleton className="mt-1 h-3 w-36" />
        {hint ? <Skeleton className="mt-1 hidden h-3 w-24 sm:block" /> : null}
      </div>
      <div className="divide-y divide-border/60">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="relative flex gap-3 py-4 sm:items-center sm:gap-4">
            <span className="absolute top-4 right-0 sm:static sm:w-24 sm:shrink-0">
              <Skeleton className="h-5 w-[4.5rem] rounded-full" />
            </span>
            {lead ? (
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
}: {
  page: AdminPageInfo;
  rows?: number;
  lead?: boolean;
  hint?: boolean;
}) {
  return (
    <div className="space-y-6">
      <AdminHeaderSkeleton page={page} action />
      <AdminListSkeleton rows={rows} lead={lead} hint={hint} />
    </div>
  );
}

/** A shadcn `Card` with a bordered title row, as the overview's panels are. */
function CardSkeleton({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-6 rounded-xl border bg-card py-6 shadow-sm",
        className,
      )}
    >
      <div className="border-b px-6 pb-6">
        <Skeleton className="h-4 w-36" />
      </div>
      {children}
    </div>
  );
}

/** Ranked rows with a meter under each title, as in "Most read posts". */
function RankRowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border/60">
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-6 py-2.5"
        >
          <div className="min-w-0">
            <Skeleton className={cn("h-4", i % 2 ? "w-1/2" : "w-3/4")} />
            <Skeleton className="mt-2 h-1 w-full rounded-full" />
          </div>
          <Skeleton className="h-4 w-6" />
        </div>
      ))}
    </div>
  );
}

/** The overview: four stat tiles, the downloads chart, rankings, recents. */
export function OverviewSkeleton() {
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <AdminHeaderSkeleton page={ADMIN_PAGES.overview} />
        <Skeleton className="h-3 w-24" />
      </div>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="flex flex-col gap-3 rounded-xl border bg-card py-6 shadow-sm"
          >
            <div className="px-6">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="mt-3 h-8 w-14" />
            </div>
            {i < 2 ? <Skeleton className="mx-6 h-8" /> : null}
            <div className="mt-auto flex items-center justify-between px-6">
              <Skeleton className="h-3 w-20" />
              {i < 2 ? <Skeleton className="h-5 w-16 rounded-full" /> : null}
            </div>
          </div>
        ))}
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <CardSkeleton className="lg:col-span-2">
          <Skeleton className="mx-6 h-40" />
        </CardSkeleton>
        <CardSkeleton>
          <RankRowsSkeleton rows={3} />
        </CardSkeleton>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <CardSkeleton>
          <RankRowsSkeleton />
        </CardSkeleton>
        <CardSkeleton>
          <RankRowsSkeleton />
        </CardSkeleton>
      </div>
    </div>
  );
}

/**
 * Analytics below its header: the KPI strip, the chart and four rankings.
 * Shown by the route's loading state, and on its own when you switch the
 * range, where the header above stays put and this region announces itself.
 */
export function AnalyticsBodySkeleton({
  announce = true,
}: {
  announce?: boolean;
}) {
  return (
    <>
      {announce ? (
        <span role="status" className="sr-only">
          Loading
        </span>
      ) : null}
      <section className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border/70 bg-border/70 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="grid gap-1.5 bg-card px-4 py-3.5">
            <Skeleton className="h-2.5 w-20" />
            <Skeleton className="h-8 w-12 sm:h-9" />
            <Skeleton className="h-2.5 w-24" />
          </div>
        ))}
      </section>

      <section className="mt-4 rounded-xl border border-border/70 bg-card p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-3 w-48" />
        </div>
        <Skeleton className="h-44 w-full" />
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <PanelSkeleton key={i}>
            <div className="divide-y divide-border/50">
              {Array.from({ length: 4 }, (_, j) => (
                <div
                  key={j}
                  className="flex items-center justify-between gap-3 px-4 py-2.5"
                >
                  <Skeleton className={cn("h-3.5", j % 2 ? "w-1/3" : "w-1/2")} />
                  <Skeleton className="h-3 w-10" />
                </div>
              ))}
            </div>
          </PanelSkeleton>
        ))}
      </div>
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
    <div className="max-w-4xl">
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
    <div className={cn("grid gap-2", className)}>
      <Skeleton className="h-3 w-24" />
      <Skeleton className="h-9 w-full" />
    </div>
  );
}

/** Share links: the new-link form, then the list of links. */
export function LinksSkeleton() {
  return (
    <div className="max-w-4xl">
      <AdminHeaderSkeleton page={ADMIN_PAGES.links} />
      <div className="mt-6 grid gap-5">
        <section className="grid gap-4 rounded-xl border border-border/70 bg-card p-4 sm:p-5">
          <Skeleton className="h-3 w-20" />
          <div className="grid gap-3 sm:grid-cols-2">
            <FieldSkeleton />
            <FieldSkeleton />
          </div>
          <FieldSkeleton />
          <ButtonSkeleton />
        </section>
        <PanelSkeleton>
          <div className="divide-y divide-border/50">
            {Array.from({ length: 3 }, (_, i) => (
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
          <Skeleton className="h-32 w-full rounded-none" />
          <div className="space-y-1.5 p-2.5">
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-2.5 w-3/5" />
            <div className="flex gap-1 pt-1">
              <Skeleton className="size-7" />
              <Skeleton className="size-7" />
              <Skeleton className="ml-auto size-7" />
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
        <ButtonSkeleton className="w-24" />
      </div>
      <div className="mt-2 space-y-1.5">
        <Skeleton className="h-3.5 w-full max-w-2xl" />
        <Skeleton className="h-3.5 w-1/2" />
      </div>
      <MediaGridSkeleton />
    </div>
  );
}

/** Tag icons: the add form, then the list of logos. */
export function KindsSkeleton() {
  return (
    <div className="max-w-4xl">
      <AdminHeaderSkeleton page={ADMIN_PAGES.kinds} />
      <section className="mt-6 grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2">
        <div className="grid content-start gap-4">
          <FieldSkeleton />
          <FieldSkeleton />
        </div>
        <Skeleton className="h-36 w-full" />
      </section>
      <div className="mt-8 flex items-center justify-between gap-3">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-8 w-48" />
      </div>
      <div className="mt-3 divide-y divide-border/60 rounded-xl border bg-card">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 p-4">
            <Skeleton className="size-9 shrink-0" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-8 w-full max-w-sm" />
            </div>
            <Skeleton className="hidden h-8 w-40 sm:block" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Settings: the About / Links / SEO switch, then the profile form. */
export function SettingsSkeleton() {
  return (
    <div className="max-w-3xl">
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

export type EditorShape = "post" | "project" | "paper" | "dataset" | "chart";

/**
 * What each editor's bar and tab row hold, so the skeleton's pieces sit where
 * the real ones will: the width of each tab's label, the header's buttons
 * ("Preview page" and "Update post" for a post, no page link for a dataset or
 * a chart), the width of the save note, and whether the first tab writes MDX
 * and so has the writing tools beside the tabs.
 */
const EDITOR_SHAPES: Record<
  EditorShape,
  { tabs: string[]; view?: string; save: string; phoneSave: string; note: string; toolbar?: true }
> = {
  post: { tabs: ["w-9", "w-23", "w-13"], view: "w-33", save: "w-38", phoneSave: "w-19", note: "w-11", toolbar: true },
  project: { tabs: ["w-8", "w-11", "w-14", "w-13"], view: "w-28", save: "w-26", phoneSave: "w-16", note: "w-11" },
  paper: { tabs: ["w-9", "w-14", "w-24", "w-13"], view: "w-28", save: "w-26", phoneSave: "w-16", note: "w-11" },
  dataset: { tabs: ["w-8", "w-10", "w-11"], save: "w-26", phoneSave: "w-16", note: "w-21" },
  chart: { tabs: ["w-8", "w-9", "w-8"], save: "w-26", phoneSave: "w-16", note: "w-11" },
};

/**
 * Lines of text: each bar centred in a box as tall as the text's line, so a
 * block of them is as tall as the text it stands in for. An empty width is a
 * blank line.
 */
function TextLines({ widths, row, bar }: { widths: string[]; row: string; bar: string }) {
  return widths.map((width, i) => (
    <div key={i} className={cn("flex items-center", row)}>
      {width ? <Skeleton className={cn(bar, width)} /> : null}
    </div>
  ));
}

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
 */
export function EditorSkeleton({ shape }: { shape: EditorShape }) {
  const { tabs, view, save, phoneSave, note, toolbar } = EDITOR_SHAPES[shape];
  return (
    <div data-editor-shell="" className="absolute inset-0 z-10 flex flex-col bg-background">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border/60 bg-background/80 pr-3 pl-4 max-[379px]:gap-1.5 max-[379px]:pl-3 sm:gap-3 sm:pr-4 sm:pl-6">
        <span role="status" className="sr-only">
          Loading
        </span>
        <div className="min-w-0 flex-1 sm:flex-initial">
          <Skeleton className="h-3.5 w-52 max-w-full sm:w-80" />
        </div>
        <Skeleton className="hidden h-5 w-19 shrink-0 rounded-full sm:block" />
        <Skeleton className="size-2 shrink-0 rounded-full sm:hidden" />
        <Skeleton className={cn("hidden h-3 shrink-0 sm:block", note)} />
        <span className="hidden flex-1 sm:block" />
        <Skeleton className="hidden h-8 w-30 shrink-0 lg:block" />
        {view ? <Skeleton className={cn("hidden h-8 shrink-0 sm:block", view)} /> : null}
        <Skeleton className={cn("h-9 shrink-0 sm:hidden", phoneSave)} />
        <Skeleton className={cn("hidden h-8 shrink-0 sm:block", save)} />
        <Skeleton className="size-9 shrink-0 lg:hidden" />
      </div>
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
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-card/40">
        <EditorPanes shape={shape} />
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

/** The preview's prose: 28px lines, a section heading, more paragraphs. */
const PROSE_LINES = ["w-full", "w-1/3", "", "", "w-full", "w-full", "w-11/12", "w-1/2", "", "w-full", "w-11/12", "w-full", "w-full", "w-2/5"];

function EditorPanes({ shape }: { shape: EditorShape }) {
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
            <TextLines widths={PROSE_LINES.slice(0, 2)} row="h-7" bar="h-3.5" />
            <div className="mt-12 mb-6 flex h-9 items-center">
              <Skeleton className="h-6 w-1/2" />
            </div>
            <TextLines widths={PROSE_LINES.slice(4)} row="h-7" bar="h-3.5" />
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
      // (four across, two by two on a phone), then the abstract.
      return (
        <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-10 sm:px-6">
          <TextLines
            widths={["w-full", "w-3/5"]}
            row="h-[2.0625rem] sm:h-[2.375rem]"
            bar="h-6 sm:h-7"
          />
          <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border/60 bg-border/60 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex flex-col gap-1 bg-background px-3 py-2.5">
                <TextLines widths={["w-20"]} row="h-3" bar="h-2" />
                <TextLines widths={["w-14"]} row="h-6" bar="h-4" />
              </div>
            ))}
          </div>
          <div className="mt-5 mb-1.5 flex h-4 items-center">
            <Skeleton className="h-2.5 w-16" />
          </div>
          <Skeleton className="h-48 w-full" />
        </div>
      );
    case "dataset":
      // Name and source, then the table with versions in a rail that, as in
      // the editor, reaches the bottom on a laptop.
      return (
        <>
          <div className="border-b border-border/70 px-4 pt-6 pb-4 sm:px-6">
            <TitleSkeleton className="h-7 w-1/3" />
            <Skeleton className="mt-2 h-3 w-2/3" />
          </div>
          <div className="grid lg:flex-1 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 px-4 py-5 sm:px-6">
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
            <div className="space-y-3 border-t border-border/70 px-4 py-5 sm:px-6 lg:border-t-0 lg:border-l">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="mt-4 h-3 w-16" />
              <Skeleton className="h-4 w-3/4" />
            </div>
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
            <div className="grid gap-3 sm:grid-cols-2">
              <FieldSkeleton />
              <FieldSkeleton />
            </div>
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

/** The draft preview: the dashed banner, the post's header, then prose. */
export function PreviewSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl px-2 py-8">
      <div className="mb-6 flex items-center justify-between rounded-lg border border-dashed border-brand/40 bg-brand/5 px-4 py-2">
        <span role="status" className="sr-only">Loading</span>
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-3 w-24" />
      </div>
      <Skeleton className="h-3 w-32" />
      <Skeleton className="mt-4 h-9 w-4/5" />
      <Skeleton className="mt-5 h-5 w-full" />
      <Skeleton className="mt-2 h-5 w-2/3" />
      <div className="mt-5 flex gap-1.5">
        <Skeleton className="h-5 w-14 rounded-full" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <div className="mt-10 space-y-6 border-t border-border/60 pt-10">
        {[4, 5, 3].map((lines, i) => (
          <div key={i} className="space-y-2.5">
            {Array.from({ length: lines }, (_, j) => (
              <Skeleton
                key={j}
                className={cn("h-4", j === lines - 1 ? "w-5/12" : "w-full")}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
