import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { libraryIndex, recordText, type Source } from "@/lib/chat/library";
import type { Code } from "@/lib/chat/code";
import { chatLookups, findFiles, readSource, searchLibrary, wordsOf } from "@/lib/chat/lookups";
import { plainText } from "@/lib/chat/plain";
import type { ExperienceRow } from "@/lib/experience";

// What the visitor chat reads (lib/chat). That no draft can be in it is
// checked against a real database in tests/integration/chat.test.ts.

describe("plainText", () => {
  it("drops what the page doesn't show", () => {
    expect(plainText("Before {/* a note\nto self */} after")).toBe("Before  after");
    expect(plainText("Before <!-- hidden --> after")).toBe("Before  after");
    expect(plainText('import X from "./x"\n\nHello')).toBe("Hello");
    expect(plainText("Shown {/* never closed\n\nSecret")).toBe("Shown");
  });

  it("keeps the words a tag draws and loses the tag", () => {
    expect(plainText('<Callout type="note">Mind the gap</Callout>')).toBe("Mind the gap");
    expect(plainText('<Milestone when="Sep 2017">Started a degree</Milestone>')).toBe("Sep 2017. Started a degree");
    expect(plainText('<Figure src="https://x.test/a.png" alt="A > b" caption="Costs, by pair" width={480} />')).toBe(
      "Costs, by pair.",
    );
    expect(plainText('<Figure src="a.png" alt="A > b" />')).toBe("A > b.");
    expect(plainText("<Photos items={[{ src: \"a\", alt: \"b\" }]} />Next")).toBe("Next");
  });

  it("keeps a link's text and not its address", () => {
    expect(plainText("See [the code](https://github.com/x/y) and ![a robot](/r.png)")).toBe("See the code and a robot");
  });

  it("reads headings, emphasis and lists as text", () => {
    expect(plainText("## Why\n\nIt was **very** *slow*.\n\n- one\n- two")).toBe("Why\n\nIt was very slow.\n\n- one\n- two");
  });

  it("leaves code and arithmetic alone", () => {
    expect(plainText("```ts title=\"a.ts\"\nconst a = <T>(x: T) => x; // {/* shown */}\n```")).toBe(
      "const a = <T>(x: T) => x; // {/* shown */}",
    );
    expect(plainText("Fees of 5 * 3 * 2 and a < b")).toBe("Fees of 5 * 3 * 2 and a < b");
  });
});

const source = (id: string, over: Partial<Source> = {}): Source => ({
  id,
  kind: "record",
  title: id,
  line: "",
  stack: [],
  words: [],
  text: "",
  ...over,
});

const library = [
  source("experience/kdb-tools", { title: "AI agents that ship kdb+ jobs", words: ["kdb", ".NET", "KX", "time-series database"] }),
  source("experience/robot", { title: "Trashbot", line: "A robot that finds bottles", words: ["C++", "Python"] }),
  source("projects/site", { title: "glyn.dev", words: ["TypeScript", "JavaScript"] }),
  source("blog/post", { title: "A post", text: "It mentions robots once, and python." }),
];
const ids = (query: string) => searchLibrary(library, query).map((f) => f.id);

describe("searchLibrary", () => {
  it("finds things by the words people use for them", () => {
    expect(ids("kdb+")).toEqual(["experience/kdb-tools"]);
    expect(ids("time series database")).toEqual(["experience/kdb-tools"]);
    expect(ids("What has he built with KX?")).toEqual(["experience/kdb-tools"]);
    expect(ids("What have you built with KX?")).toEqual(["experience/kdb-tools"]);
    expect(ids("robots")).toEqual(["experience/robot", "blog/post"]);
  });

  it("tells languages with like names apart", () => {
    expect(wordsOf("C++, C# and .NET.")).toEqual(["c++", "c#", "and", ".net"]);
    expect(ids("java")).toEqual([]);
    expect(ids("c#")).toEqual([]);
    expect(ids("c++")).toEqual(["experience/robot"]);
    expect(ids(".net")).toEqual(["experience/kdb-tools"]);
  });

  it("puts what has every word before what has one", () => {
    expect(ids("python robot")[0]).toBe("experience/robot");
  });

  it("finds nothing when there is nothing", () => {
    expect(ids("rust")).toEqual([]);
    expect(ids("?!")).toEqual([]);
  });

  it("gives back only what the index already says", () => {
    for (const found of searchLibrary(library, "robot")) expect(Object.keys(found)).toEqual(["id", "title", "line"]);
  });
});

describe("findFiles", () => {
  const files = ["README.md", "package.json", "lib/deal.ts", "lib/dealSchedule.ts", "app/deal/page.tsx", "tests/unit/deal.test.ts", "lib/money.ts"];

  it("finds files by the words in their names, the closest first", () => {
    expect(findFiles(files, "deal schedule")[0]).toBe("lib/dealSchedule.ts");
    expect(findFiles(files, "How does the deal work?")).toEqual(["lib/deal.ts", "lib/dealSchedule.ts", "tests/unit/deal.test.ts", "app/deal/page.tsx"]);
    expect(findFiles(files, "package.json")).toEqual(["package.json"]);
    expect(findFiles(files, "robots")).toEqual([]);
  });

  it("shows what is nearest the top when there is nothing to go by", () => {
    expect(findFiles(files, "").slice(0, 2)).toEqual(["README.md", "package.json"]);
    expect(findFiles(Array.from({ length: 99 }, (_, i) => `f${i}.ts`), "")).toHaveLength(30);
  });
});

describe("opening a file", () => {
  const repo = source("github/me/chores", { kind: "repo", title: "me/Chores" });
  const asked: string[] = [];
  const texts: Record<string, string> = {
    "lib/deal.ts": "one\ntwo\r\nthree\n",
    "lib/long.ts": Array.from({ length: 900 }, (_, i) => `line ${i + 1} ${"x".repeat(40)}`).join("\n"),
    "lib/gone.ts": "",
  };
  const { files, open } = chatLookups([...library, repo], {
    files: async () => Object.keys(texts),
    open: async (id, path) => {
      asked.push(`${id}/${path}`);
      return path === "lib/gone.ts" ? null : { text: texts[path], href: `https://github.com/me/Chores/blob/c0/${path}` };
    },
  });

  it("numbers its lines", async () => {
    expect((await open("github/me/chores", "lib/deal.ts"))?.seen).toEqual({
      repo: "github/me/chores", path: "lib/deal.ts", from: 1, to: 3, of: 3, code: "1| one\n2| two\n3| three",
    });
  });

  it("takes a repository and a path the ways they might be written", async () => {
    for (const id of ["me/chores", "github/me/Chores", "https://github.com/me/Chores"]) {
      expect((await open(id, "./Lib/Deal.ts"))?.seen.path, id).toBe("lib/deal.ts");
      expect((await files(id, "deal"))?.files, id).toEqual(["lib/deal.ts"]);
    }
  });

  it("reads a long one in parts", async () => {
    const { seen } = (await open("me/chores", "lib/long.ts"))!;
    expect(seen).toMatchObject({ from: 1, of: 900 });
    expect(seen.code.length).toBeLessThanOrEqual(8_000);
    expect((await open("me/chores", "lib/long.ts", seen.to + 1))?.seen.code).toMatch(new RegExp(`^${seen.to + 1}\\| line ${seen.to + 1} `));
    expect((await open("me/chores", "lib/long.ts", 5_000))?.seen).toMatchObject({ from: 900, to: 900 });
  });

  it("asks GitHub for nothing that isn't on the repository's list", async () => {
    asked.length = 0;
    for (const path of ["../../other/secret/main/a.ts", "lib/../.env", ".env", "https://evil.test/a.ts", "lib/deal.ts?ref=x", "lib"]) {
      expect(await open("me/chores", path), path).toBeNull();
    }
    for (const id of ["me/other", "experience/robot", "../me/chores", "github/me"]) {
      expect(await open(id, "lib/deal.ts"), id).toBeNull();
      expect(await files(id, ""), id).toBeNull();
    }
    expect(asked).toEqual([]);
    expect(await open("me/chores", "lib/gone.ts")).toBeNull();
  });
});

describe("readSource", () => {
  it("takes an id the ways it might be written", () => {
    for (const id of ["experience/robot", "/experience/robot", "glyn.dev/experience/robot", "https://glyn.dev/experience#robot", " Experience/Robot "]) {
      expect(readSource(library, id)?.id, id).toBe("experience/robot");
    }
  });

  it("opens nothing that isn't in the library", () => {
    for (const id of ["experience/no-such", "robot", "../admin", "admin/posts", "experience/robot/../../admin", "*", ""]) {
      expect(readSource(library, id), id).toBeNull();
    }
  });
});

describe("a record as text", () => {
  const row = (over: Partial<ExperienceRow>): ExperienceRow => ({
    id: "1", slug: "a", career: false, date: "2020-03", parent: null, branch: null, title: "Trashbot", summary: "A robot",
    organisation: null, ended: null, parts: [], teamSize: null, highlights: [], stack: [], links: [], pages: [], ...over,
  });

  it("carries the team and what can be opened, and doesn't make a point of having nothing", () => {
    const job = row({ id: "2", career: true, title: "Engineering Physics", organisation: "UBC", ended: "2021" });
    const robot = row({
      parent: "2",
      teamSize: 4,
      parts: [{ key: "what-changed", label: "what changed", text: "", changes: [{ before: "3 frames", after: "60 frames" }] }],
      links: [{ label: "code", href: "https://github.com/x/y" }],
      pages: [{ label: "project page", href: "/projects/robot" }],
    });
    const text = recordText(robot, [job, robot], "learning");
    expect(text).toContain("Where: at Engineering Physics, UBC");
    expect(text).toContain("Team: 4 of us");
    expect(text).toContain("before: 3 frames");
    expect(text).toContain("A visitor can open: code");
    expect(text).toContain("Part of: learning");
    expect(text).toContain("projects/robot");
    // An address would be one it could repeat.
    expect(text).not.toContain("https://");
    expect(recordText(job, [job, robot])).not.toMatch(/proof|own account|visitor/i);
    expect(recordText(job, [job, robot])).toContain("Done there: Trashbot");
  });
});

describe("the chat's way in", () => {
  it("is a line for each thing it can read", () => {
    expect(libraryIndex(library).split("\n")).toHaveLength(library.length);
  });

  it("can only look things up", () => {
    const code: Code = { files: async () => [], open: async () => null };
    expect(Object.keys(chatLookups(library, code))).toEqual(["search", "read", "files", "open"]);
  });

  it("imports none of the admin's readers, operations or keys", () => {
    for (const file of readdirSync("lib/chat")) {
      const text = readFileSync(path.join("lib/chat", file), "utf8");
      const imports = [...text.matchAll(/from "([^"]+)"/g)].map(([, from]) => from);
      for (const from of imports) {
        expect(from, `${file} imports ${from}`).not.toMatch(/^@\/lib\/(ops|mcp|actions|data\/admin|data\/visits)/);
      }
    }
  });
});
