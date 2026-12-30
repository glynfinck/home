/** How far back the Analytics pages look, in days. */
export const ANALYTICS_RANGES = [7, 30, 90, 365] as const;
export const DEFAULT_ANALYTICS_DAYS = 30;

export function analyticsDays(requested: string | null | undefined): number {
  const days = Number(requested);
  return ANALYTICS_RANGES.includes(days as (typeof ANALYTICS_RANGES)[number]) ? days : DEFAULT_ANALYTICS_DAYS;
}

/**
 * What the Analytics pages are narrowed to. It lives in the address, so
 * Visits and Questions share it, a reload keeps it, and every number that can
 * be clicked is a plain link.
 */
export type VisitFilter = {
  days: number;
  /** Words that all have to be there. */
  q: string;
  /** A site, `/r/<code>` for a share link, or `direct`. */
  from: string | null;
  page: string | null;
  country: string | null;
  device: Device | null;
  visitor: string | null;
  /** Which questions to list. */
  show: Shown;
  /** Which page of the list, from 1. */
  list: number;
};
export type Device = "mobile" | "desktop";

export const SHOWN = ["all", "unsure", "refused", "mine"] as const;
export type Shown = (typeof SHOWN)[number];

/** What one filter at a time can be taken off by, in the order the chips stand. */
export const NARROWED_BY = ["from", "page", "country", "device", "visitor"] as const;
export type NarrowedBy = (typeof NARROWED_BY)[number];

export const DIRECT = "direct";

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

export function readFilter(params: Params): VisitFilter {
  const get = (name: string) => {
    const value = params instanceof URLSearchParams ? params.get(name) : params[name];
    return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 300) || null;
  };
  const device = get("device");
  const show = get("show") as Shown;
  return {
    days: analyticsDays(get("days")),
    q: get("q") ?? "",
    from: get("from"),
    page: get("page"),
    country: get("country"),
    device: device === "mobile" || device === "desktop" ? device : null,
    visitor: get("visitor"),
    show: SHOWN.includes(show) ? show : "all",
    list: Math.max(1, Math.floor(Number(get("list"))) || 1),
  };
}

/** The address of `path` with the filter, changed. Changing anything goes back to the top of the list. */
export function filterHref(path: string, filter: VisitFilter, change: Partial<VisitFilter> = {}): string {
  const next = { ...filter, list: 1, ...change };
  const params = new URLSearchParams();
  if (next.days !== DEFAULT_ANALYTICS_DAYS) params.set("days", String(next.days));
  if (next.q) params.set("q", next.q);
  for (const name of NARROWED_BY) if (next[name]) params.set(name, next[name]);
  if (next.show !== "all") params.set("show", next.show);
  if (next.list > 1) params.set("list", String(next.list));
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

/**
 * What on an Analytics page is about to change on the way from one filter to
 * another: everything under the toolbar, only its list, or nothing.
 */
export function changing(from: VisitFilter, to: VisitFilter): "body" | "list" | null {
  const differ = (Object.keys(from) as (keyof VisitFilter)[]).filter((name) => from[name] !== to[name]);
  if (differ.length === 0) return null;
  return differ.every((name) => name === "show" || name === "list") ? "list" : "body";
}

/** Whether it leaves anyone out. */
export const narrows = (filter: VisitFilter): boolean =>
  Boolean(filter.q) || NARROWED_BY.some((name) => filter[name]);
