import { describe, expect, it } from "vitest";

import { isSlashCommand, linkText, replaceRange, wrapText } from "@/lib/text-edit";

describe("replaceRange", () => {
  it("puts the caret after inline text by default", () => {
    const edit = replaceRange("ab", 1, 1, "XY");
    expect(edit.value).toBe("aXYb");
    expect(edit.selection).toEqual([3, 3]);
  });

  it("separates a block from the text around it with blank lines", () => {
    const edit = replaceRange("para one\nmore", 8, 8, "$$\nx\n$$", { block: true });
    expect(edit.value).toBe("para one\n\n$$\nx\n$$\n\nmore");
    expect(edit.selection).toEqual([17, 17]);
  });

  it("adds only what is missing around a block", () => {
    expect(replaceRange("a\n\n", 3, 3, "B", { block: true }).value).toBe("a\n\nB\n");
    expect(replaceRange("a\n", 2, 2, "B", { block: true }).value).toBe("a\n\nB\n");
    expect(replaceRange("", 0, 0, "B", { block: true }).value).toBe("B\n");
  });

  it("drops the slash that opened the insert menu", () => {
    const value = "intro\n/";
    const edit = replaceRange(value, 6, 7, '<Chart slug="x" />', { block: true });
    expect(edit.value).toBe('intro\n\n<Chart slug="x" />\n');
  });

  it("selects within the inserted text when asked", () => {
    const { text, select } = wrapText("", "$", "$", "x");
    const edit = replaceRange("a  b", 2, 2, text, { select });
    expect(edit.value).toBe("a $x$ b");
    expect(edit.value.slice(...edit.selection)).toBe("x");
  });
});

describe("wrapText and linkText", () => {
  it("wraps the selection and keeps it selected", () => {
    expect(wrapText("bold", "**", "**", "text")).toEqual({ text: "**bold**", select: [2, 6] });
  });

  it("selects the URL when the link already has a label", () => {
    const { text, select } = linkText("docs");
    expect(text).toBe("[docs](https://)");
    expect(text.slice(...select)).toBe("https://");
  });

  it("selects the label when there is none yet", () => {
    const { text, select } = linkText("");
    expect(text.slice(...select)).toBe("link");
  });
});

describe("isSlashCommand", () => {
  it("opens on a slash at the start of a line", () => {
    expect(isSlashCommand("", "/", 1)).toBe(true);
    expect(isSlashCommand("a\n", "a\n/", 3)).toBe(true);
  });

  it("ignores a slash inside a line or a paste", () => {
    expect(isSlashCommand("a", "a/", 2)).toBe(false);
    expect(isSlashCommand("", "/x", 2)).toBe(false);
  });
});
