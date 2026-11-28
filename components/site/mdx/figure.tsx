/* eslint-disable @next/next/no-img-element */

/**
 * MDX image block. Full width by default; `width` caps it and centers the
 * figure — a bare number is pixels, otherwise any CSS width:
 * `<Figure src="…" alt="…" width={480} />`, `width="480"`, or `width="60%"`.
 *
 * The image is a button that opens the site-wide fullscreen viewer
 * (`components/site/image-lightbox.tsx`). The button has no handler of its
 * own, so this stays a server component and renders in the admin preview.
 */
export function Figure({
  src,
  alt,
  caption,
  width,
}: {
  src: string;
  alt: string;
  caption?: string;
  width?: number | string;
}) {
  return (
    <figure
      data-figure
      className="my-8"
      style={
        width !== undefined
          ? {
              maxWidth:
                typeof width === "number" || /^\d+$/.test(width)
                  ? `${width}px`
                  : width,
              marginLeft: "auto",
              marginRight: "auto",
            }
          : undefined
      }
    >
      <ZoomableImage src={src} alt={alt} caption={caption} block />
      {caption ? (
        <figcaption className="figure-label mt-2 text-center text-sm text-muted-foreground">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

/**
 * A plain Markdown image (`![alt](src "title")`). It sits inside a paragraph,
 * so it stays phrasing content (no <figure>), but opens fullscreen too.
 */
export function MdxImage({
  src,
  alt,
  title,
}: {
  src?: string;
  alt?: string;
  title?: string;
}) {
  if (!src) return null;
  return <ZoomableImage src={src} alt={alt ?? ""} caption={title} />;
}

function ZoomableImage({
  src,
  alt,
  caption,
  block,
}: {
  src: string;
  alt: string;
  caption?: string;
  block?: boolean;
}) {
  return (
    <button
      type="button"
      data-lightbox
      data-lightbox-src={src}
      data-lightbox-alt={alt}
      data-lightbox-caption={caption}
      aria-label={
        alt ? `View image fullscreen: ${alt}` : "View image fullscreen"
      }
      className={
        (block ? "block w-full " : "inline-block max-w-full align-middle ") +
        "cursor-zoom-in rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      }
    >
      <img
        src={src}
        alt={alt}
        className={
          (block ? "w-full " : "max-w-full ") +
          "rounded-lg border border-border"
        }
      />
    </button>
  );
}
