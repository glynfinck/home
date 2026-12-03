/**
 * The About page's timeline is written into its text: each
 * `<Milestone when="Sep 2017">…</Milestone>` is one entry, placed where it
 * belongs in the story. The page reads them back out (in the order written)
 * to draw the timeline beside the text, and numbers them so each tag in the
 * text has its own id to scroll to.
 */

export type Milestone = {
  when: string;
  /** The entry's text, inline MDX (links allowed). */
  text: string;
  /** Still to come (a date after today), drawn dashed as "next". */
  next: boolean;
  /** Id of the tag in the text. */
  id: string;
};

function slug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function milestoneId(when: string, n?: number | string) {
  return n === undefined || n === ""
    ? `when-${slug(when)}`
    : `milestone-${n}`;
}

const TAG = /<Milestone\b((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
const CLOSE = "</Milestone>";
const ATTR = (name: string) =>
  new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`);

function attr(attrs: string, name: string) {
  const match = attrs.match(ATTR(name));
  return match ? (match[1] ?? match[2] ?? "").trim() : "";
}

type Found = { start: number; tagEnd: number; attrs: string; text: string };

function find(source: string): Found[] {
  const out: Found[] = [];
  for (const match of source.matchAll(TAG)) {
    const start = match.index ?? 0;
    const tagEnd = start + match[0].length;
    let text = "";
    if (!match[2]) {
      // An unclosed tag still counts, so numbers match numberMilestones.
      const close = source.indexOf(CLOSE, tagEnd);
      if (close >= 0) text = source.slice(tagEnd, close).trim();
    }
    out.push({ start, tagEnd, attrs: match[1] ?? "", text });
  }
  return out;
}

/** Gives each `<Milestone>` its number (`n="0"`, …) so ids are unique. */
export function numberMilestones(source: string) {
  let i = 0;
  return source.replace(TAG, (tag, attrs: string, self: string) => {
    const cleaned = attrs.replace(/\s+n=(?:"[^"]*"|'[^']*')/, "");
    return `<Milestone n="${i++}"${cleaned}${self}>`;
  });
}

const MONTHS = [
  "jan", "feb", "mar", "apr", "may", "jun",
  "jul", "aug", "sep", "oct", "nov", "dec",
];

/** "Mar 2027" -> {2027, 2}, "2019" -> {2019, null}; null if no year. */
function parseWhen(when: string): { year: number; month: number | null } | null {
  const years = when.match(/\b(19|20)\d{2}\b/g);
  if (!years) return null;
  const year = Number(years[years.length - 1]);
  const m = when
    .toLowerCase()
    .match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/);
  return { year, month: m ? MONTHS.indexOf(m[1]) : null };
}

function isNext(when: string, today: Date) {
  const parsed = parseWhen(when);
  if (!parsed) return false;
  const y = today.getFullYear();
  return (
    parsed.year > y ||
    (parsed.year === y && parsed.month !== null && parsed.month > today.getMonth())
  );
}

/** The milestones in an About text, in the order written. */
export function readMilestones(source: string, today = new Date()): Milestone[] {
  return find(source)
    .map((found, i) => ({ found, i }))
    .filter(({ found }) => attr(found.attrs, "when") && found.text)
    .map(({ found, i }) => {
      const when = attr(found.attrs, "when");
      return { when, text: found.text, next: isNext(when, today), id: milestoneId(when, i) };
    });
}

/** Id of an older `<When at="…" />` chapter marker. */
export const whenId = (at: string) => `when-${slug(at)}`;
