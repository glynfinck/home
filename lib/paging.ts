/** One page of a list that is already whole, and where it is in it. Past the end is the last page. */
export function paged<T>(all: T[], at: number, size: number) {
  const pages = Math.max(1, Math.ceil(all.length / size));
  const page = Math.min(Math.max(1, at), pages);
  const start = (page - 1) * size;
  const rows = all.slice(start, start + size);
  return {
    rows,
    total: all.length,
    pages,
    at: page,
    /** Which rows these are, counted from 1. */
    first: rows.length ? start + 1 : 0,
    last: start + rows.length,
  };
}

export type Paged = Omit<ReturnType<typeof paged>, "rows">;

/** The pages to offer: the ends, this one and its neighbours, with null for what is left out. */
export function pagesAround(at: number, pages: number): (number | null)[] {
  const shown = [...new Set([1, at - 1, at, at + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return shown.flatMap((n, i) => {
    const gap = i > 0 ? n - shown[i - 1] : 1;
    // A gap of one is as short as the page itself.
    return gap === 2 ? [n - 1, n] : gap > 2 ? [null, n] : [n];
  });
}
