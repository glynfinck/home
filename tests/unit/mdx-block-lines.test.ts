import { compile } from "@mdx-js/mdx";
import { describe, expect, it } from "vitest";

import { mdxOptions } from "@/lib/mdx";
import {
  blocksTouched,
  changedLines,
  rehypeMarkBlockLines,
  rehypeRecordBlockLines,
} from "@/lib/mdx-block-lines";

const SOURCE = [
  "First paragraph,", // 1
  "on two lines.", // 2
  "", // 3
  "## A heading", // 4
  "", // 5
  "$$", // 6
  "a = b", // 7
  "$$", // 8
  "", // 9
  '<Callout type="tip">A tip.</Callout>', // 10
  "", // 11
  "Last paragraph.", // 12
  "", // 13
].join("\n");

describe("block lines in the preview", () => {
  it("marks every top-level block with the line it starts on, maths and embeds included", async () => {
    const code = String(
      await compile(SOURCE, {
        ...mdxOptions.mdxOptions,
        rehypePlugins: [
          rehypeRecordBlockLines,
          ...mdxOptions.mdxOptions.rehypePlugins,
          rehypeMarkBlockLines,
        ],
      }),
    );
    // KaTeX replaces the display maths (line 6) and drops its position; the
    // Callout (line 10) gets the line as a prop.
    for (const line of [1, 4, 6, 10, 12]) expect(code).toContain(`"data-line": "${line}"`);
  });
});

describe("changedLines", () => {
  it("finds the first and last changed line", () => {
    expect(changedLines("a\nb\nc", "a\nB\nc")).toEqual({ first: 2, last: 2 });
    expect(changedLines("a\nb\nc", "a\nb\nc")).toBeNull();
  });

  it("reports an insertion as an empty range before a line", () => {
    expect(changedLines("a\nc", "a\nb\nc")).toEqual({ first: 2, last: 1 });
  });
});

describe("blocksTouched", () => {
  const starts = [1, 4, 6, 10, 12];
  const edit = (after: string) => blocksTouched(starts, SOURCE, changedLines(SOURCE, after)!);
  const lines = SOURCE.split("\n");
  const replace = (line: number, text: string) =>
    lines.map((l, i) => (i === line - 1 ? text : l)).join("\n");
  const insert = (line: number, ...text: string[]) =>
    [...lines.slice(0, line - 1), ...text, ...lines.slice(line - 1)].join("\n");

  it("finds the paragraph being typed in", () => {
    expect(edit(replace(2, "on two lines, now longer."))).toEqual({ blocks: [0] });
    expect(edit(replace(7, "a = b + c"))).toEqual({ blocks: [2] });
    expect(edit(replace(10, '<Callout type="tip">A better tip.</Callout>'))).toEqual({ blocks: [3] });
  });

  it("counts a line typed straight after a paragraph as part of it", () => {
    expect(edit(replace(3, "and a third."))).toEqual({ blocks: [0] });
  });

  it("places a new paragraph between blocks, or at the end", () => {
    expect(edit(insert(4, "A new paragraph.", ""))).toEqual({ before: 1 });
    expect(edit(`${SOURCE}\nA closing line.`)).toEqual({ before: 5 });
  });

  it("treats a block without a line as part of the block before it", () => {
    expect(blocksTouched([1, undefined, 6], SOURCE, { first: 4, last: 4 })).toEqual({ blocks: [0, 1] });
  });
});
