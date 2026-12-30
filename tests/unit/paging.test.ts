import { describe, expect, it } from "vitest";

import { paged, pagesAround } from "@/lib/paging";

const rows = Array.from({ length: 45 }, (_, i) => i + 1);

describe("paged", () => {
  it("gives one page and says where it is", () => {
    expect(paged(rows, 2, 20)).toMatchObject({ total: 45, pages: 3, at: 2, first: 21, last: 40 });
    expect(paged(rows, 3, 20).rows).toEqual([41, 42, 43, 44, 45]);
  });
  it("stops at the last page", () => {
    expect(paged(rows, 99, 20)).toMatchObject({ at: 3, first: 41, last: 45 });
  });
  it("has one page when there is nothing", () => {
    expect(paged([], 1, 20)).toEqual({ rows: [], total: 0, pages: 1, at: 1, first: 0, last: 0 });
  });
});

describe("pagesAround", () => {
  it("offers the ends and the neighbours", () => {
    expect(pagesAround(6, 12)).toEqual([1, null, 5, 6, 7, null, 12]);
    expect(pagesAround(1, 12)).toEqual([1, 2, null, 12]);
    expect(pagesAround(12, 12)).toEqual([1, null, 11, 12]);
  });
  it("names a page rather than leave one out", () => {
    expect(pagesAround(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(pagesAround(1, 3)).toEqual([1, 2, 3]);
    expect(pagesAround(2, 2)).toEqual([1, 2]);
  });
});
