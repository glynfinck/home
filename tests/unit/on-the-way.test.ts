import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Where the reader is heading, from the tap until the page is there. The bar's
// address and the router are played here: `at()` is the address changing, and
// `arrive()` the page saying so, which can come later.

let at: (href: string) => void;
let assign: ReturnType<typeof vi.fn>;
let back: () => void;
let way: typeof import("@/lib/on-the-way");

/** Whether a tap on a link to it would still be let through: a second one isn't. */
const headingFor = (href: string) => !way.setOff(href);

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  const listeners = new Set<() => void>();
  assign = vi.fn();
  const location = { href: "", origin: "", pathname: "", search: "", assign };
  at = (href) => {
    const { origin, pathname, search, href: whole } = new URL(href, "https://glyn.dev");
    Object.assign(location, { origin, pathname, search, href: whole });
  };
  back = () => listeners.forEach((listener) => listener());
  vi.stubGlobal("window", {
    location,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  });
  at("/questions");
  way = await import("@/lib/on-the-way");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("on the way to a page", () => {
  it("lets the first tap through and not a second one on the same link", () => {
    expect(way.setOff("/questions?show=mine")).toBe(true);
    expect(way.setOff("/questions?show=mine")).toBe(false);
    expect(way.setOff("/questions?show=mine#list")).toBe(false);
    expect(way.setOff("/questions?show=unsure")).toBe(true);
  });

  it("lets every tap to where the reader is through", () => {
    expect(way.setOff("/questions#list")).toBe(true);
    expect(way.setOff("/questions#list")).toBe(true);
    expect(way.setOff("https://example.com/questions")).toBe(true);
  });

  it("is over when the address has changed", () => {
    way.setOff("/questions?show=mine");
    at("/questions?show=mine");
    way.arrive();
    at("/elsewhere");
    expect(way.setOff("/questions?show=mine")).toBe(true);
  });

  it("is over when it lands somewhere else, as a page behind the login does", () => {
    way.setOff("/admin");
    at("/login");
    way.arrive();
    expect(way.setOff("/admin")).toBe(true);
  });

  it("isn't over at late news of the page before", () => {
    way.setOff("/questions?show=mine");
    at("/questions?show=mine");
    way.setOff("/questions?show=unsure");
    way.arrive();
    expect(headingFor("/questions?show=unsure")).toBe(true);
  });

  it("isn't over when the page that was given up for this one still comes", () => {
    way.setOff("/questions?show=mine");
    way.setOff("/questions?show=unsure");
    at("/questions?show=mine");
    way.arrive();
    expect(headingFor("/questions?show=unsure")).toBe(true);
  });

  it("is over at Back", () => {
    way.setOff("/questions?show=mine");
    back();
    expect(way.setOff("/questions?show=mine")).toBe(true);
  });

  it("has the browser go there when the page never comes, and only then", () => {
    way.setOff("/questions?show=mine#list");
    at("/questions?show=mine");
    vi.advanceTimersByTime(20_000);
    expect(assign).not.toHaveBeenCalled();
    way.setOff("/projects");
    vi.advanceTimersByTime(20_000);
    expect(assign).toHaveBeenCalledExactlyOnceWith("/projects");
  });
});
