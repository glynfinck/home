import "server-only";

import { z } from "zod";

import type { Source } from "@/lib/chat/library";
import { can } from "@/lib/permissions";

/**
 * The two things the visitor chat can do: search what is published, and read
 * one record or page of it. Both work on the library they are handed
 * (lib/chat/library.ts) and hold no way to the database, so there is nothing
 * for a clever question to talk them into.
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
      // One that has every word goes before one that has a single word often.
      return { source, score: score + hits * 10 };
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

/** What the chat may look things up with. Refuses if the matrix ever stops letting it read the site. */
export function chatLookups(library: Source[]) {
  if (!can("chat", "site:read")) throw new Error("The chat may not read the site");
  return {
    search: (query: string) => searchLibrary(library, query),
    read: (id: string) => readSource(library, id),
  };
}
