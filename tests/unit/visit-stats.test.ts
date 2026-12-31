import { describe, expect, it } from "vitest";

import { filterHref, narrows, readFilter } from "@/lib/visit-filter";
import {
  conversationsOf,
  endingOf,
  questionMatches,
  sourceOf,
  summarise,
  trailOf,
  visitMatches,
  visitsOf,
  type PageView,
  type Question,
} from "@/lib/visit-stats";

const NOW = new Date("2026-12-30T16:00:00Z");
const at = (time: string, day = "2026-12-30") => `${day}T${time}:00.000Z`;

const view = (visitor: string, path: string, created_at: string, over: Partial<PageView> = {}): PageView => ({
  visitor,
  path,
  created_at,
  referrer: null,
  ref_code: null,
  country: "GB",
  device: "mobile",
  ...over,
});
const question = (over: Partial<Question> = {}): Question => ({
  id: crypto.randomUUID(),
  conversation_id: "c1",
  asker: "a1",
  visitor: "ann",
  page: "/experience",
  question: "What have you built with robotics?",
  answer: "An arm that sorts recycling.",
  outcome: "answered",
  over_limit: null,
  doubted: false,
  unsure: false,
  mine: false,
  referrer: null,
  ref_code: null,
  country: "GB",
  device: "mobile",
  cost: 0.01,
  asked_at: at("15:05"),
  ...over,
});

// As the database hands them over: newest first.
const VIEWS = [
  view("ann", "/experience", at("15:03")),
  view("ann", "/experience", at("15:02")),
  view("ann", "/", at("15:00"), { referrer: "linkedin.com", ref_code: "linkedin" }),
  view("bob", "/projects/jonz", at("09:00"), { country: "CA", device: "desktop", referrer: "google.com" }),
  view("cat", "/", at("08:00", "2026-12-20"), { country: null, device: "desktop" }),
];
const LABELS = new Map([["/r/linkedin", "LinkedIn profile"]]);
const none = readFilter({});

describe("the filter in the address", () => {
  it("comes back out of the address it makes", () => {
    const filter = readFilter({ days: "90", q: "rust ", from: "/r/linkedin", country: "GB", device: "mobile", show: "unsure", list: "3" });
    expect(filter).toEqual({
      days: 90, q: "rust", from: "/r/linkedin", page: null, country: "GB", device: "mobile", visitor: null, show: "unsure", list: 3,
    });
    expect(readFilter(new URL(filterHref("/x", filter, { list: 3 }), "http://a").searchParams)).toEqual(filter);
  });

  it("leaves out what is as usual, and takes no notice of nonsense", () => {
    expect(filterHref("/admin/analytics", none)).toBe("/admin/analytics");
    expect(readFilter({ days: "-1", device: "fridge", show: "secrets", list: "-4", q: "  " })).toEqual(none);
    expect(readFilter({ q: ["a", "b"] }).q).toBe("a");
  });

  it("goes back to the top of the list when it changes", () => {
    const third = { ...none, list: 3 };
    expect(filterHref("/x", third, { country: "GB" })).toBe("/x?country=GB");
    expect(filterHref("/x", third, { list: 4 })).toBe("/x?list=4");
  });

  it("knows when it leaves someone out", () => {
    expect(narrows({ ...none, days: 7, show: "mine" })).toBe(false);
    expect(narrows({ ...none, q: "rust" })).toBe(true);
    expect(narrows({ ...none, visitor: "ann" })).toBe(true);
  });
});

describe("visits", () => {
  const visits = visitsOf(VIEWS, [question()]);
  const [ann, bob, cat] = visits;

  it("are one person's day, newest first, with how they got here", () => {
    expect(visits.map((v) => v.visitor)).toEqual(["ann", "bob", "cat"]);
    expect(ann).toMatchObject({ start: at("15:00"), end: at("15:03"), sources: ["/r/linkedin", "linkedin.com"], country: "GB" });
    expect(cat.sources).toEqual(["direct"]);
    expect(ann.questions).toHaveLength(1);
    expect(bob.questions).toEqual([]);
  });

  it("list the pages in order, a reload once, up to the question", () => {
    expect(trailOf(ann.views)).toEqual(["/", "/experience"]);
    expect(trailOf(ann.views, at("15:01"))).toEqual(["/"]);
  });

  const who = (over: Partial<typeof none>) =>
    visits.filter((v) => visitMatches(v, { ...none, ...over }, LABELS)).map((v) => v.visitor);

  it.each([
    ["everything", {}, ["ann", "bob", "cat"]],
    ["a share link", { from: "/r/linkedin" }, ["ann"]],
    ["the site the link was on", { from: "linkedin.com" }, ["ann"]],
    ["nowhere in particular", { from: "direct" }, ["cat"]],
    ["a page", { page: "/projects/jonz" }, ["bob"]],
    ["a country and a device", { country: "CA", device: "desktop" as const }, ["bob"]],
    ["words from a page", { q: "JONZ" }, ["bob"]],
    ["a country by its name", { q: "united kingdom" }, ["ann"]],
    ["what a share link is called", { q: "linkedin profile" }, ["ann"]],
    ["what they asked", { q: "robotics" }, ["ann"]],
    ["all the words, not any of them", { q: "robotics canada" }, []],
  ])("are found by %s", (_, over, expected) => {
    expect(who(over)).toEqual(expected);
  });

  it("are counted by day, source, page, country and device", () => {
    const sum = summarise(visits, 14, NOW);
    expect(sum).toMatchObject({ visitors: 3, views: 5, today: 2, lastWeek: 2, previousWeek: 1, onSiteNow: 0 });
    expect(sum.series).toHaveLength(14);
    expect(sum.series.at(-1)).toEqual({ date: "2026-12-30", visitors: 2, views: 4 });
    expect(sum.links).toEqual([{ key: "linkedin", visitors: 1, views: 3 }]);
    expect(sum.sources.map((s) => s.key).sort()).toEqual(["direct", "google.com", "linkedin.com"]);
    expect(sum.referrers.map((s) => s.key)).not.toContain("direct");
    expect(sum.pages[0]).toEqual({ key: "/", visitors: 2, views: 2 });
    expect(sum.countries.map((c) => c.key).sort()).toEqual(["CA", "GB"]);
    expect(sum.devices[0]).toEqual({ key: "desktop", visitors: 2, views: 2 });
    expect(summarise(visitsOf([view("ann", "/", "2026-12-30T15:58:00.000Z")]), 7, NOW).onSiteNow).toBe(1);
  });
});

describe("questions", () => {
  it("say where they came from, a share link before the site it was on", () => {
    expect(sourceOf(question({ referrer: "linkedin.com", ref_code: "linkedin" }))).toBe("/r/linkedin");
    expect(sourceOf(question({ referrer: "google.com" }))).toBe("google.com");
    expect(sourceOf(question())).toBe("direct");
  });

  it.each([
    ["words in the question", { q: "robotics built" }, true],
    ["words in the answer", { q: "recycling" }, true],
    ["the page it was asked on", { page: "/experience" }, true],
    ["another page", { page: "/" }, false],
    ["the site they came from", { from: "google.com" }, true],
    ["another way in", { from: "direct" }, false],
    ["words that aren't there", { q: "robotics rust" }, false],
  ])("are searched by %s", (_, over, expected) => {
    expect(questionMatches(question({ referrer: "google.com" }), { ...none, ...over })).toBe(expected);
  });

  it("end in an answer, in not knowing, or refused", () => {
    const ending = (over: Partial<Question>) => endingOf(question(over), NOW.getTime());
    expect(ending({})).toBe("answered");
    expect(ending({ outcome: "stopped" })).toBe("answered");
    expect(ending({ unsure: true })).toBe("unsure");
    for (const outcome of ["limit", "bot", "failed"]) expect(ending({ outcome })).toBe("refused");
    // Still being answered, and one that never came back.
    expect(ending({ outcome: "asked", asked_at: at("15:59") })).toBe("answered");
    expect(ending({ outcome: "asked", asked_at: at("15:05") })).toBe("refused");
  });

  it("are shown with the rest of their conversation, and which one was looked for", () => {
    const [first, second] = [question({ id: "1" }), question({ id: "2", question: "and Rust?", asked_at: at("15:06") })];
    const other = question({ id: "3", conversation_id: "c2", asked_at: at("15:30") });
    const found = conversationsOf([other, second, first], (q) => q.id === "2");
    expect(found).toHaveLength(1);
    expect(found[0].questions.map((q) => [q.id, q.found])).toEqual([["1", false], ["2", true]]);
    expect(conversationsOf([other, second, first], () => true).map((c) => c.id)).toEqual(["c2", "c1"]);
  });
});
