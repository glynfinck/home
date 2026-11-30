/**
 * Finding images that load from another site.
 *
 * Every image the site shows should live in the `media` bucket, so a page
 * never breaks (or changes) because someone else moved a file. These are the
 * pure helpers: spot image URLs on other hosts in MDX and in image fields,
 * and swap them for their copies. The copying itself is server-only, in
 * `lib/external-images-copy.ts`.
 */

/** One external image URL found in a piece of MDX, by character position. */
export type ExternalImageMatch = { url: string; start: number; end: number };

/** An external image and the Media copy that replaced it. */
export type CopiedImage = { from: string; to: string };

/**
 * Origins that count as ours: the Supabase project (its Storage serves the
 * `media` bucket) and the site itself.
 */
export function ownOrigins(): string[] {
  return [process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SITE_URL]
    .map((value) => {
      try {
        return value ? new URL(value).origin : null;
      } catch {
        return null;
      }
    })
    .filter((origin): origin is string => !!origin);
}

/**
 * True for an absolute http(s) URL (or a protocol-relative `//host/…`) on a
 * host that isn't ours. Site paths (`/og.png`), `data:` URIs and our own
 * Storage are fine.
 */
export function isExternalImageUrl(value: string, own: string[]): boolean {
  const raw = value.trim();
  if (!/^(https?:)?\/\//i.test(raw)) return false;
  try {
    const url = new URL(raw.startsWith("//") ? `https:${raw}` : raw);
    return !own.includes(url.origin);
  } catch {
    return false;
  }
}

/**
 * Blank out code (fenced blocks and inline spans) without moving anything,
 * so an image URL quoted in a code sample is left alone.
 */
function maskCode(mdx: string): string {
  const blank = (text: string) => text.replace(/[^\n]/g, " ");
  let fence: string | null = null;
  const lines = mdx.split("\n").map((line) => {
    const open = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (open && open[1][0] === fence[0] && open[1].length >= fence.length) fence = null;
      return blank(line);
    }
    if (open) {
      fence = open[1];
      return blank(line);
    }
    return line.replace(/(`+)[^`\n]*?\1/g, blank);
  });
  return lines.join("\n");
}

// `<Figure src="…">`, `<img src='…'>`, `<Image src={"…"}>`. The attribute
// list may span lines and hold quoted `>`s.
const TAG_SRC =
  /<(?:Figure|img|Image)\b(?:[^>"'{}]|"[^"]*"|'[^']*'|\{[^}]*\})*?\bsrc=\{?\s*(["'])([^"'\n]+)\1/g;
// `![alt](url)`, `![alt](<url> "title")`
const MD_IMAGE = /!\[[^\]\n]*\]\(\s*<?([^\s)>]+)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;

/** Every image in `mdx` that loads from another site, in source order. */
export function findExternalImages(mdx: string, own: string[]): ExternalImageMatch[] {
  const masked = maskCode(mdx);
  const found: ExternalImageMatch[] = [];

  for (const match of masked.matchAll(TAG_SRC)) {
    const url = match[2];
    // The URL is the last thing matched, so it ends where the match does,
    // one quote short.
    const end = match.index + match[0].length - 1;
    found.push({ url, start: end - url.length, end });
  }
  for (const match of masked.matchAll(MD_IMAGE)) {
    const url = match[1];
    const start = match.index + match[0].indexOf(url, match[0].indexOf("]("));
    found.push({ url, start, end: start + url.length });
  }

  return found
    .filter((m) => isExternalImageUrl(m.url, own))
    .sort((a, b) => a.start - b.start);
}

/** Swap each external image URL in `mdx` for its copy, leaving the rest. */
export function replaceExternalImages(
  mdx: string,
  own: string[],
  copies: Map<string, string>,
): string {
  let out = mdx;
  // Back to front, so earlier positions stay valid
  for (const m of findExternalImages(mdx, own).reverse()) {
    const to = copies.get(m.url);
    if (to) out = out.slice(0, m.start) + to + out.slice(m.end);
  }
  return out;
}

/**
 * Put copies into a form's values after a save: every string that is, or
 * contains, a copied URL gets the Media URL instead. Used by the admin
 * editors so the form shows what was saved.
 */
export function applyCopies<T>(values: T, copied: CopiedImage[] | undefined): T {
  if (!copied || copied.length === 0) return values;
  const swap = (value: unknown): unknown => {
    if (typeof value === "string") {
      return copied.reduce((s, { from, to }) => s.split(from).join(to), value);
    }
    if (Array.isArray(value)) return value.map(swap);
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).map(([k, v]) => [k, swap(v)]),
      );
    }
    return value;
  };
  return swap(values) as T;
}

/** "Copied 2 images into Media" style suffix for a save toast. */
export function copiedNote(copied: CopiedImage[] | undefined): string {
  const n = copied?.length ?? 0;
  if (n === 0) return "";
  return ` · copied ${n} outside image${n === 1 ? "" : "s"} into Media`;
}
