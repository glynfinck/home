import { describe, expect, it } from "vitest";

import { numberMilestones, readMilestones } from "@/lib/about-timeline";

const SOURCE = `Intro.

<Milestone when="2017">Built [CALVIN](/projects/calvin)</Milestone>
<Milestone when='2019'>Capstones</Milestone>

A paragraph.

<Milestone when="Mar 2027">Paris half, <Countdown to="2027-03-07" /></Milestone>
`;

describe("readMilestones", () => {
  const today = new Date("2026-12-03T12:00:00Z");

  it("reads entries in the order written, with ids matching numberMilestones", () => {
    const found = readMilestones(SOURCE, today);
    expect(found.map((m) => m.when)).toEqual(["2017", "2019", "Mar 2027"]);
    expect(found[0].text).toBe("Built [CALVIN](/projects/calvin)");
    expect(found.map((m) => m.id)).toEqual(["milestone-0", "milestone-1", "milestone-2"]);
    const numbered = numberMilestones(SOURCE);
    expect(numbered).toContain('<Milestone n="0" when="2017">');
    expect(numbered).toContain(`<Milestone n="1" when='2019'>`);
    expect(numbered).toContain('<Milestone n="2" when="Mar 2027">');
  });

  it("marks entries after today as next", () => {
    expect(readMilestones(SOURCE, today).map((m) => m.next)).toEqual([false, false, true]);
  });

  it("skips tags with no date or no text but keeps numbering in step", () => {
    const found = readMilestones(
      `<Milestone when="">x</Milestone>\n<Milestone when="2020">Ok</Milestone>`,
      today,
    );
    expect(found).toEqual([{ when: "2020", text: "Ok", next: false, id: "milestone-1" }]);
  });

  it("numbers again without doubling n", () => {
    expect(numberMilestones(numberMilestones(SOURCE))).toBe(numberMilestones(SOURCE));
  });
});
