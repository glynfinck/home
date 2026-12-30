import "server-only";

import { z } from "zod";

import type { Code } from "@/lib/chat/code";
import type { Source } from "@/lib/chat/library";
import { can } from "@/lib/permissions";

/**
 * The four things the visitor chat can do: search what is published, read one
 * record or page of it, find files in a public repository by their names, and
 * open one. They work on the library they are handed (lib/chat/library.ts) and
 * the way into the repositories (lib/chat/code.ts), and hold no way to the
 * database, so there is nothing for a clever question to talk them into.
 *
 * They run as the `chat` role whoever is asking, Glyn included, and aren't in
 * OPERATIONS (lib/ops/index.ts): the admin's connector doesn't offer them, and
 * the chat has none of the admin's.
 */
export const searchInput = z.object({
  query: z.string().trim().min(1).max(80).describe("A word or two, such as kdb+ or robotics"),
});
export const readInput = z.object({
  id: z.string().trim().min(1).max(200).describe("An id from the index or a search, such as experience/jonz"),
});
const repoInput = z.string().trim().min(1).max(200).describe("The id of a repository, such as github/jonzapp/jonz");
export const filesInput = z.object({
  repo: repoInput,
  about: z.string().trim().max(80).default("").describe("Words that would be in the names of the files or folders, such as deal schedule"),
});
export const openInput = z.object({
  repo: repoInput,
  path: z.string().trim().min(1).max(400).describe("A path from files, such as lib/deal.ts"),
  from: z.number().int().min(1).default(1).describe("The line to start at, for the rest of a long file"),
});

export type Found = Pick<Source, "id" | "title" | "line">;

const MOST_FOUND = 6;

/** Words that say nothing about what is being looked for. */
const IDLE = new Set(
  "a about an and any are as at built by did do does ever for from glyn had has have he him his how i in is it know made me my of on or that the this to us use used using was we what when where which who with work worked you your".split(" "),
);

/** `Kdb+,` → `kdb+`. The signs in C++, C# and .NET are part of the name. */
export const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9+#.]+/)
    .map((w) => w.replace(/\.+$/, ""))
    .filter(Boolean);

/** The same word, or the same but for its ending: `robot` and `robots`, `kdb` and `kdb+`, not `java` and `javascript`. */
const same = (a: string, b: string) => {
  if (a === b) return true;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return short.length >= 3 && long.length - short.length <= 3 && long.startsWith(short);
};

export function searchLibrary(library: Source[], query: string): Found[] {
  const all = wordsOf(query);
  const wanted = all.filter((w) => !IDLE.has(w));
  const terms = wanted.length > 0 ? wanted : all;
  if (terms.length === 0) return [];

  return library
    .map((source) => {
      const places: [Set<string>, number][] = [
        [new Set(wordsOf(source.title)), 5],
        [new Set([...source.stack, ...source.words].flatMap(wordsOf)), 4],
        [new Set(wordsOf(source.line)), 3],
        [new Set(wordsOf(source.text)), 1],
      ];
      let score = 0;
      let hits = 0;
      for (const term of terms) {
        const best = places.reduce(
          (sum, [words, worth]) => sum + ([...words].some((w) => same(w, term)) ? worth : 0),
          0,
        );
        if (best > 0) hits += 1;
        score += best;
      }
      // One that has every word goes before one that has a single word often,
      // and what the site says of a thing goes before the code of it.
      return { source, score: score + hits * 10 - (hits > 0 && source.kind === "repo" ? 4 : 0) };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.source.id.localeCompare(b.source.id))
    .slice(0, MOST_FOUND)
    .map(({ source: { id, title, line } }) => ({ id, title, line }));
}

/** By its id, with or without the slash or the site's name in front. */
export const readSource = (library: Source[], id: string): Source | null => {
  const wanted = id.trim().toLowerCase().replace(/^(https?:\/\/)?(www\.)?glyn\.dev/, "").replace(/^\/+|\/+$/g, "").replace(/^experience#/, "experience/");
  return library.find((s) => s.id === wanted) ?? null;
};

const MOST_FILES = 30;

/** `lib/chat/useChat.ts` → `lib`, `chat`, `use`, `chat`, `ts` */
const pathWords = (path: string) => wordsOf(path.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replaceAll(".", " "));

/** The files whose names have the words, the closest first. With no words, the ones at the top. */
export function findFiles(files: string[], about: string): string[] {
  const all = wordsOf(about).flatMap((w) => w.split(".")).filter(Boolean);
  const wanted = all.filter((w) => !IDLE.has(w));
  const terms = wanted.length > 0 ? wanted : all;
  if (terms.length === 0) return files.slice(0, MOST_FILES);
  return files
    .map((path) => {
      const cut = path.lastIndexOf("/") + 1;
      const [folders, name] = [pathWords(path.slice(0, cut)), pathWords(path.slice(cut))];
      const score = terms.reduce(
        (sum, term) => sum + (name.some((w) => same(w, term)) ? 3 : 0) + (folders.some((w) => same(w, term)) ? 2 : 0),
        0,
      );
      return { path, score };
    })
    .filter(({ score }) => score > 0)
    // They come nearest the top first, and stay that way among equals.
    .sort((a, b) => b.score - a.score)
    .slice(0, MOST_FILES)
    .map(({ path }) => path);
}

export type Opened = {
  repo: string;
  path: string;
  from: number;
  to: number;
  /** Lines in all of it. */
  of: number;
  /** As the chat reads it, with a number before each line. */
  code: string;
};
/** A file that was opened, kept to quote from. */
export type OpenFile = { lines: string[]; href: string };

/** What one look at a file gives, about 2,500 tokens. */
const MAX_CODE = 8_000;
const MAX_LINE = 300;

/** What the chat may look things up with. Refuses if the matrix ever stops letting it read the site. */
export function chatLookups(library: Source[], code: Code) {
  if (!can("chat", "site:read")) throw new Error("The chat may not read the site");
  const repoOf = (id: string) => {
    const wanted = id.trim().toLowerCase().replace(/^(https?:\/\/)?(www\.)?github\.com\//, "").replace(/^\/+|\/+$/g, "").replace(/^(?!github\/)/, "github/");
    return library.find((s) => s.kind === "repo" && s.id === wanted) ?? null;
  };
  return {
    search: (query: string) => searchLibrary(library, query),
    read: (id: string) => readSource(library, id),
    files: async (repo: string, about: string): Promise<{ repo: string; files: string[] } | null> => {
      const source = repoOf(repo);
      return source && { repo: source.id, files: findFiles(await code.files(source.id), about) };
    },
    /** Only a file on the repository's list, so a path can't lead anywhere else. */
    open: async (repo: string, path: string, from = 1): Promise<{ seen: Opened; file: OpenFile } | null> => {
      const source = repoOf(repo);
      if (!source) return null;
      const wanted = path.trim().replace(/^(\.?\/)+/, "");
      const files = await code.files(source.id);
      const known = files.find((f) => f === wanted) ?? files.find((f) => f.toLowerCase() === wanted.toLowerCase());
      const got = known && (await code.open(source.id, known));
      if (!known || !got) return null;
      const lines = got.text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
      const start = Math.min(from, lines.length);
      const shown: string[] = [];
      let size = 0;
      for (let n = start; n <= lines.length; n++) {
        const line = `${n}| ${lines[n - 1].slice(0, MAX_LINE)}`;
        size += line.length + 1;
        if (size > MAX_CODE && shown.length > 0) break;
        shown.push(line);
      }
      return {
        seen: { repo: source.id, path: known, from: start, to: start + shown.length - 1, of: lines.length, code: shown.join("\n") },
        file: { lines, href: got.href },
      };
    },
  };
}
