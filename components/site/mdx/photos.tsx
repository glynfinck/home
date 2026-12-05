/**
 * A row of photos, each a `<Figure>`:
 *
 * ```mdx
 * <Photos>
 *   <Figure src="…" alt="…" caption="Santorini, August 2023" />
 *   <Figure src="…" alt="…" caption="Lombok, October 2023" />
 * </Photos>
 * ```
 *
 * Side by side from a tablet up, cropped to one shape (`aspect`, 4/5 by
 * default) so portrait and landscape shots line up; on a phone the row
 * scrolls sideways, one and a bit photos at a time. Each photo still opens
 * whole in the fullscreen viewer.
 *
 * Server-safe (no hooks, no icons), so the admin preview can use it as is.
 */
export function Photos({
  aspect = "4/5",
  children,
}: {
  aspect?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      data-photos
      style={{ "--photo-aspect": aspect } as React.CSSProperties}
      className="photos not-prose my-8 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 sm:grid sm:auto-cols-fr sm:grid-flow-col sm:overflow-visible sm:pb-0"
    >
      {children}
    </div>
  );
}
