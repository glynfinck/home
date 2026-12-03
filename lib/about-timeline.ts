import type { TimelineEntry } from "@/lib/settings";

/**
 * The About page's story can carry `<When at="2023" title="…" />` markers.
 * When it does, the timeline sits beside the text oldest first and follows the
 * reader: each entry is tied to the marker for its part of the story.
 */

export type StoryMarker = { at: string; title: string; id: string };

export type PlacedEntry = TimelineEntry & {
  /** Id of the marker this entry belongs to. */
  anchor: string;
  /** Still to come (a date after today), drawn dashed as "next". */
  next: boolean;
};

export function whenId(at: string) {
  return `when-${at
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;
}

const MARKER = /<When\b([^>]*?)\/?>/g;
const ATTR = (name: string) => new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`);

/** The `<When>` markers in an MDX source, in order. */
export function readMarkers(source: string): StoryMarker[] {
  const out: StoryMarker[] = [];
  for (const match of source.matchAll(MARKER)) {
    const attrs = match[1] ?? "";
    const at = attrs.match(ATTR("at"));
    if (!at) continue;
    const value = (at[1] ?? at[2] ?? "").trim();
    if (!value) continue;
    const title = attrs.match(ATTR("title"));
    out.push({
      at: value,
      title: (title?.[1] ?? title?.[2] ?? "").trim(),
      id: whenId(value),
    });
  }
  return out;
}

const MONTHS = [
  "jan", "feb", "mar", "apr", "may", "jun",
  "jul", "aug", "sep", "oct", "nov", "dec",
];

/** "Mar 2027" -> 2027-03-01, "2019" -> 2019-01-01; null if no year. */
function parseWhen(when: string): { year: number; month: number | null } | null {
  const years = when.match(/\b(19|20)\d{2}\b/g);
  if (!years) return null;
  const year = Number(years[years.length - 1]);
  const m = when.toLowerCase().match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/);
  return { year, month: m ? MONTHS.indexOf(m[1]) : null };
}

/** A marker's year; words like "Now" sort after every year. */
function markerYear(at: string) {
  const parsed = parseWhen(at);
  return parsed ? parsed.year : Number.POSITIVE_INFINITY;
}

/**
 * Ties each timeline entry (stored newest first) to the last marker at or
 * before its year, and returns them oldest first. Entries dated after `today`
 * are "next".
 */
export function placeEntries(
  timeline: TimelineEntry[],
  markers: StoryMarker[],
  today = new Date(),
): PlacedEntry[] {
  if (markers.length === 0) return [];
  const thisYear = today.getFullYear();
  const thisMonth = today.getMonth();
  return [...timeline].reverse().map((entry) => {
    const parsed = parseWhen(entry.when);
    const next =
      parsed !== null &&
      (parsed.year > thisYear ||
        (parsed.year === thisYear &&
          parsed.month !== null &&
          parsed.month > thisMonth));
    let anchor = markers[0].id;
    if (next) anchor = markers[markers.length - 1].id;
    else if (parsed) {
      for (const marker of markers) {
        if (markerYear(marker.at) <= parsed.year) anchor = marker.id;
      }
    }
    return { ...entry, anchor, next };
  });
}
