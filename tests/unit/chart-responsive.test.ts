import { describe, expect, it } from "vitest";

import {
  chartLegend,
  rowsForSpec,
  mergePatch,
  specForBreakpoint,
} from "@/lib/charts/responsive";

describe("mergePatch", () => {
  it("follows RFC 7386 for objects", () => {
    expect(
      mergePatch({ a: 1, b: { c: 2, d: 3 } }, { b: { c: null, e: 4 }, f: 5 }),
    ).toEqual({ a: 1, b: { d: 3, e: 4 }, f: 5 });
  });

  it("replaces arrays given as arrays", () => {
    expect(mergePatch({ v: [1, 2, 3] }, { v: [9] })).toEqual({ v: [9] });
  });

  it("patches, removes and appends array elements by index", () => {
    const layers = [{ mark: "rule" }, { mark: "line" }, { mark: "text", dx: 2 }];
    expect(
      mergePatch(layers, { "0": null, "2": { dx: 4 }, "3": { mark: "point" } }),
    ).toEqual([{ mark: "line" }, { mark: "text", dx: 4 }, { mark: "point" }]);
  });

  it("does not mutate its input", () => {
    const target = { layer: [{ a: 1 }] };
    mergePatch(target, { layer: { "0": { a: 2 } } });
    expect(target).toEqual({ layer: [{ a: 1 }] });
  });
});

describe("specForBreakpoint", () => {
  const spec = {
    mark: "bar",
    usermeta: { narrow: { mark: "point" } },
  };

  it("applies the phone patch to the narrow copy only", () => {
    expect(specForBreakpoint(spec, "narrow").mark).toBe("point");
    expect(specForBreakpoint(spec, "wide")).toBe(spec);
  });

  it("leaves a spec without a phone patch alone", () => {
    const plain = { mark: "bar" };
    expect(specForBreakpoint(plain, "narrow")).toBe(plain);
  });
});

describe("chartLegend", () => {
  it("reads items and defaults to phones only", () => {
    expect(
      chartLegend({
        usermeta: {
          legend: {
            items: [
              { label: "optimal exit", symbol: "b*", mark: "dashed" },
              { label: "bad mark", mark: "squiggle" },
              { nope: true },
            ],
          },
        },
      }),
    ).toEqual({
      on: "narrow",
      items: [
        { label: "optimal exit", symbol: "b*", mark: "dashed", color: undefined },
        { label: "bad mark", symbol: undefined, mark: undefined, color: undefined },
      ],
    });
  });

  it("is undefined when nothing is declared", () => {
    expect(chartLegend({})).toBeUndefined();
    expect(chartLegend({ usermeta: { legend: { items: [] } } })).toBeUndefined();
  });
});

describe("rowsForSpec", () => {
  it("keeps only the datasets a compiled spec defines", () => {
    // A phone layout that drops the label layer leaves `labels` out of the
    // compiled spec; handing it to the view anyway throws in the browser.
    expect(
      rowsForSpec(
        { data: [{ name: "main" }, { name: "annotations" }, { name: "data_0", source: "main" }] },
        { main: [1], annotations: [2], labels: [3] },
      ),
    ).toEqual({ main: [1], annotations: [2] });
  });
});
