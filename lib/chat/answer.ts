import "server-only";

import { isStepCount, streamText, tool, type LanguageModel, type LanguageModelUsage } from "ai";

import type { Code } from "@/lib/chat/code";
import type { ChatEvent } from "@/lib/chat/events";
import { figuresIn } from "@/lib/chat/figures";
import { libraryIndex, type Source } from "@/lib/chat/library";
import { MAX_LOOKUPS, MAX_READ, MAX_WRITTEN, type Turn } from "@/lib/chat/limits";
import {
  chatLookups,
  filesInput,
  openInput,
  readInput,
  searchInput,
  type Found,
  type OpenFile,
  type Opened,
} from "@/lib/chat/lookups";
import { AnswerReader, idsNamed } from "@/lib/chat/pieces";
import { asked, instructions } from "@/lib/chat/prompt";

/** Tokens, by what they cost. */
export type Usage = { read: number; cacheRead: number; cacheWrite: number; written: number };

export type Result = {
  outcome: "answered" | "stopped" | "failed";
  answer: string;
  /** The records and pages it read, by id, and the files, by their paths under a repository's. */
  opened: string[];
  usage: Usage;
};

const NOUNS: Record<Source["kind"], [string, string]> = {
  record: ["record", "records"],
  project: ["project", "projects"],
  post: ["post", "posts"],
  paper: ["paper", "papers"],
  page: ["page", "pages"],
  repo: ["repository", "repositories"],
};

/** "Found 2 records and 1 post" */
export function foundText(found: Found[], library: Source[]): string {
  const counts = Object.entries(NOUNS)
    .map(([kind, nouns]) => {
      const n = found.filter((f) => library.find((s) => s.id === f.id)?.kind === kind).length;
      return n && `${n} ${nouns[n === 1 ? 0 : 1]}`;
    })
    .filter(Boolean);
  if (counts.length === 0) return "Found nothing";
  return `Found ${counts.length > 1 ? `${counts.slice(0, -1).join(", ")} and ` : ""}${counts.at(-1)}`;
}

/** What each lookup is called in the window, and what it says it is looking for. */
const STEPS: Record<string, { tool: Extract<ChatEvent, { type: "step" }>["tool"]; about: (input: Record<string, string>) => string }> = {
  search: { tool: "Search", about: ({ query }) => `"${query}"` },
  read: { tool: "Read", about: ({ id }) => id },
  files: { tool: "Files", about: ({ repo, about }) => (about ? `${repo}, "${about}"` : repo) },
  open: { tool: "Open", about: ({ repo, path }) => `${repo}/${path}` },
};

const NONE_LEFT = { problem: "No lookups left. Answer from what you have" };
const NO_REPO = { problem: "No repository has that id" };

type Output = Found[] | { id: string } | { repo: string; files: string[] } | Opened | { problem: string };

/** What the window says came of a lookup. */
function outcomeOf(output: Output, library: Source[]): { text: string; opened?: string } {
  if (Array.isArray(output)) return { text: foundText(output, library) };
  if ("problem" in output) return { text: output.problem.split(". ")[0] };
  if ("files" in output) {
    const n = output.files.length;
    return { text: n === 0 ? "Found no files by that name" : `Found ${n} ${n === 1 ? "file" : "files"}` };
  }
  if ("path" in output) {
    const { from, to, of, repo } = output;
    const all = from === 1 && to === of;
    return { text: all ? `Read all ${of} lines` : `Read lines ${from} to ${to} of ${of}`, opened: repo };
  }
  const kind = library.find((s) => s.id === output.id)!.kind;
  return { text: kind === "repo" ? "Read its README" : `Opened the ${NOUNS[kind][0]}`, opened: output.id };
}

const add = (total: Usage, step: LanguageModelUsage): Usage => {
  const { cacheReadTokens = 0, cacheWriteTokens = 0 } = step.inputTokenDetails;
  return {
    read: total.read + Math.max(0, (step.inputTokens ?? 0) - cacheReadTokens - cacheWriteTokens),
    cacheRead: total.cacheRead + cacheReadTokens,
    cacheWrite: total.cacheWrite + cacheWriteTokens,
    written: total.written + (step.outputTokens ?? 0),
  };
};

/**
 * Answers one question from the library, telling `emit` as it goes. It never
 * throws: whatever happens, it comes back with what was said and what it cost.
 */
export async function answerQuestion(
  {
    library,
    code,
    turns,
    question,
    page,
    model,
    signal,
  }: {
    library: Source[];
    code: Code;
    turns: Turn[];
    question: string;
    page: string;
    model: LanguageModel;
    signal?: AbortSignal;
  },
  emit: (event: ChatEvent) => void,
): Promise<Result> {
  const lookups = chatLookups(library, code);
  const opened = new Set<string>();
  const files = new Map<string, OpenFile>();
  const seen = new Set(turns.flatMap((t) => idsNamed(t.answer)));
  let looked = 0;
  let usage: Usage = { read: 0, cacheRead: 0, cacheWrite: 0, written: 0 };
  let answering = false;

  // Every number the site has given the chat. An answer can't use any other,
  // and one that only a question has isn't the site's.
  const figures = new Set(figuresIn([libraryIndex(library), ...turns.map((t) => t.answer)].join("\n")));
  const learn = (...texts: string[]) => texts.forEach((text) => figuresIn(text).forEach((f) => figures.add(f)));

  const newReader = () =>
    new AnswerReader(
      library,
      (id) => seen.has(id),
      (id, path) => files.get(`${id}/${path}`),
      (figure) => figures.has(figure),
    );
  let reader = newReader();
  const system = instructions(library);
  const say = (events: ChatEvent[]) => events.forEach(emit);

  /** What the step being written when it was cut off can have cost, at most. */
  const unfinished = (): Usage => ({
    ...usage,
    cacheWrite: usage.cacheWrite + Math.ceil((system.length + question.length) / 3),
    written: usage.written + MAX_WRITTEN,
  });
  const done = (outcome: Result["outcome"]): Result => ({
    outcome,
    answer: reader.answer.trim(),
    opened: [...opened],
    usage: outcome === "answered" ? usage : unfinished(),
  });

  try {
    const { stream } = streamText({
      model,
      instructions: {
        role: "system",
        content: system,
        providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } },
      },
      messages: [
        ...turns.flatMap((t) => [
          { role: "user" as const, content: t.question },
          { role: "assistant" as const, content: t.answer },
        ]),
        { role: "user" as const, content: asked(question, page) },
      ],
      tools: {
        search: tool({
          description: "Find records and pages that mention something",
          inputSchema: searchInput,
          execute: ({ query }) => {
            if (++looked > MAX_LOOKUPS) return [];
            const found = lookups.search(query);
            found.forEach((f) => seen.add(f.id));
            return found;
          },
        }),
        read: tool({
          description: "Read one record or page in full, by its id",
          inputSchema: readInput,
          execute: ({ id }) => {
            if (++looked > MAX_LOOKUPS) return NONE_LEFT;
            const source = lookups.read(id);
            if (!source) return { problem: "Nothing on the site has that id" };
            opened.add(source.id);
            learn(source.title, source.text);
            [source.id, ...(source.shows ?? [])].forEach((s) => seen.add(s));
            return { id: source.id, title: source.title, text: source.text };
          },
        }),
        files: tool({
          description: "Find files in a public repository by words in their names, or list what is at its top",
          inputSchema: filesInput,
          execute: async ({ repo, about }) => {
            if (++looked > MAX_LOOKUPS) return NONE_LEFT;
            const found = await lookups.files(repo, about);
            if (!found) return NO_REPO;
            seen.add(found.repo);
            learn(...found.files);
            return found;
          },
        }),
        open: tool({
          description: "Read one file of a public repository, or the next part of a long one",
          inputSchema: openInput,
          execute: async ({ repo, path, from }) => {
            if (++looked > MAX_LOOKUPS) return NONE_LEFT;
            const got = await lookups.open(repo, path, from);
            if (!got) return { problem: "That file can't be opened. Find its path with files" };
            const at = `${got.seen.repo}/${got.seen.path}`;
            files.set(at, got.file);
            // Without the number put before each line, which nobody wrote.
            learn(got.seen.code.replace(/^\d+\| /gm, ""));
            opened.add(at);
            seen.add(got.seen.repo);
            return got.seen;
          },
        }),
      },
      stopWhen: isStepCount(MAX_LOOKUPS + 1),
      prepareStep: ({ stepNumber, steps }) => {
        const last = steps.at(-1)?.usage.inputTokens ?? 0;
        const out = steps.reduce((sum, s) => sum + (s.usage.outputTokens ?? 0), 0);
        const spent = steps.reduce((sum, s) => sum + (s.usage.inputTokens ?? 0), 0);
        // One more lookup means reading all of it again, and what it finds
        // twice. Past that point it answers with what it has.
        const enough = stepNumber >= MAX_LOOKUPS || looked >= MAX_LOOKUPS || spent + last * 2 > MAX_READ;
        return {
          ...(enough && { toolChoice: "none" as const }),
          maxOutputTokens: Math.max(500, MAX_WRITTEN - out),
        };
      },
      reasoning: "low",
      maxRetries: 1,
      timeout: { totalMs: 45_000 },
      abortSignal: signal,
      providerOptions: { gateway: { tags: ["glyn.dev-chat"] } },
      // Reported below, from the stream.
      onError: () => {},
    });

    for await (const part of stream) {
      switch (part.type) {
        case "tool-call":
          if (part.invalid) break;
          emit({
            type: "step",
            id: part.toolCallId,
            tool: STEPS[part.toolName].tool,
            about: STEPS[part.toolName].about(part.input as Record<string, string>).replace("github/", ""),
          });
          break;
        case "tool-result":
          emit({ type: "result", id: part.toolCallId, ...outcomeOf(part.output as Output, library) });
          break;
        case "text-delta":
          answering = true;
          say(reader.push(part.text));
          break;
        case "reset-step":
          if (answering) emit({ type: "again" });
          reader = newReader();
          break;
        case "finish-step":
          usage = add(usage, part.usage);
          break;
        case "abort":
          // By the visitor, or by the clock.
          return done(signal?.aborted ? "stopped" : "failed");
        case "error":
          throw part.error;
      }
    }
    say(reader.end());
    if (reader.madeUp.length > 0) console.warn("chat left out numbers it hadn't read:", reader.madeUp.join(", "));
    // An answer that is all cards is an answer. One with nothing in it isn't.
    return done(reader.answer.trim() ? "answered" : "failed");
  } catch (error) {
    if (signal?.aborted) return done("stopped");
    console.error("chat answer failed", error instanceof Error ? `${error.name}: ${error.message}` : error);
    return done("failed");
  }
}
