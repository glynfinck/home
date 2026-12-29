import "server-only";

import { isStepCount, streamText, tool, type LanguageModel, type LanguageModelUsage } from "ai";

import type { ChatEvent } from "@/lib/chat/events";
import type { Source } from "@/lib/chat/library";
import { MAX_READ, MAX_WRITTEN, type Turn } from "@/lib/chat/limits";
import { chatLookups, readInput, searchInput, type Found } from "@/lib/chat/lookups";
import { AnswerReader, idsNamed } from "@/lib/chat/pieces";
import { asked, instructions } from "@/lib/chat/prompt";

/** Tokens, by what they cost. */
export type Usage = { read: number; cacheRead: number; cacheWrite: number; written: number };

export type Result = {
  outcome: "answered" | "stopped" | "failed";
  answer: string;
  /** The records and pages it read, by id. */
  opened: string[];
  usage: Usage;
};

/** Searches and reads one answer may do. */
export const MAX_LOOKUPS = 3;

const NOUNS: Record<Source["kind"], [string, string]> = {
  record: ["record", "records"],
  project: ["project", "projects"],
  post: ["post", "posts"],
  paper: ["paper", "papers"],
  page: ["page", "pages"],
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
    turns,
    question,
    page,
    model,
    signal,
  }: {
    library: Source[];
    turns: Turn[];
    question: string;
    page: string;
    model: LanguageModel;
    signal?: AbortSignal;
  },
  emit: (event: ChatEvent) => void,
): Promise<Result> {
  const lookups = chatLookups(library);
  const opened = new Set<string>();
  const seen = new Set(turns.flatMap((t) => idsNamed(t.answer)));
  let looked = 0;
  let usage: Usage = { read: 0, cacheRead: 0, cacheWrite: 0, written: 0 };
  let answering = false;

  const newReader = () => new AnswerReader(library, (id) => seen.has(id));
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
            if (++looked > MAX_LOOKUPS) return { problem: "No lookups left. Answer from what you have" };
            const source = lookups.read(id);
            if (!source) return { problem: "Nothing on the site has that id" };
            opened.add(source.id);
            seen.add(source.id);
            return { id: source.id, title: source.title, text: source.text };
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
            tool: part.toolName === "search" ? "Search" : "Read",
            about: part.toolName === "search" ? `"${(part.input as { query: string }).query}"` : (part.input as { id: string }).id,
          });
          break;
        case "tool-result": {
          const output = part.output as Found[] | { id: string } | { problem: string };
          if (Array.isArray(output)) emit({ type: "result", id: part.toolCallId, text: foundText(output, library) });
          else if ("problem" in output) emit({ type: "result", id: part.toolCallId, text: output.problem.split(". ")[0] });
          else {
            const kind = library.find((s) => s.id === output.id)!.kind;
            emit({ type: "result", id: part.toolCallId, text: `Opened the ${NOUNS[kind][0]}`, opened: output.id });
          }
          break;
        }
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
    // An answer that is all cards is an answer. One with nothing in it isn't.
    return done(reader.answer.trim() ? "answered" : "failed");
  } catch (error) {
    if (signal?.aborted) return done("stopped");
    console.error("chat answer failed", error instanceof Error ? `${error.name}: ${error.message}` : error);
    return done("failed");
  }
}
