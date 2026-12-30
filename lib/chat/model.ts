import "server-only";

import { simulateReadableStream, type LanguageModel } from "ai";

import type { Found } from "@/lib/chat/lookups";
import type { ChatModel } from "@/lib/settings";

type Model = Exclude<LanguageModel, string> & { specificationVersion: "v4" };
type Options = Parameters<Model["doStream"]>[0];
type Part = Awaited<ReturnType<Model["doStream"]>>["stream"] extends ReadableStream<infer P> ? P : never;

/**
 * The model that answers: by name through the Vercel AI Gateway, which signs
 * in by itself on Vercel and takes AI_GATEWAY_API_KEY anywhere else. With
 * neither, as in the tests and on a laptop without a key, a stand-in answers
 * from the same lookups for free.
 */
export const chatModel = (name: ChatModel): LanguageModel =>
  process.env.VERCEL || process.env.AI_GATEWAY_API_KEY ? name : standIn;

/** Searches for the last word asked, reads the first thing found, and shows it. */
const standIn: Model = {
  specificationVersion: "v4",
  provider: "stand-in",
  modelId: "stand-in",
  supportedUrls: {},
  doGenerate: () => Promise.reject(new Error("The stand-in only streams")),
  doStream: async ({ prompt }: Options) => ({
    stream: simulateReadableStream({ chunks: [...reply(prompt)], initialDelayInMs: 150, chunkDelayInMs: 15 }),
  }),
};

function* reply(prompt: Options["prompt"]): Generator<Part> {
  const last = prompt.at(-1);
  const question = prompt.findLast((m) => m.role === "user")?.content.map((c) => (c.type === "text" ? c.text : "")).join("") ?? "";
  const text = question.match(/<question>\n([\s\S]*)\n<\/question>/)?.[1] ?? "";
  const results = last?.role === "tool" ? last.content.flatMap((c) => (c.type === "tool-result" ? [c] : [])) : [];
  const output = results[0]?.output.type === "json" ? results[0].output.value : null;

  yield { type: "stream-start", warnings: [] };
  let reason: "stop" | "tool-calls" = "stop";
  if (results.length === 0) {
    reason = "tool-calls";
    const word = text.toLowerCase().match(/[a-z0-9+#.]+/g)?.at(-1)?.replace(/\.$/, "") || "work";
    yield { type: "tool-call", toolCallId: "search-1", toolName: "search", input: JSON.stringify({ query: word }) };
  } else if (results[0].toolName === "search" && Array.isArray(output) && output.length > 0) {
    reason = "tool-calls";
    const { id } = output[0] as unknown as Found;
    yield { type: "tool-call", toolCallId: "read-1", toolName: "read", input: JSON.stringify({ id }) };
  } else {
    const read = output && !Array.isArray(output) ? (output as { id?: string; title?: string }) : null;
    const answer = read?.id
      ? `The closest thing on the site is ${read.title}. This is the stand-in talking, not the AI.\n\n::entry ${read.id}\n::entry experience/not-a-record\n::next what can I check for myself?\n::next where have you used python?`
      : "I haven't written about that here, so it's one to ask me directly.\n\n::contact\n::next what can I check for myself?";
    yield { type: "text-start", id: "answer" };
    for (const delta of answer.match(/[\s\S]{1,7}/g) ?? []) yield { type: "text-delta", id: "answer", delta };
    yield { type: "text-end", id: "answer" };
  }
  yield {
    type: "finish",
    finishReason: { unified: reason, raw: undefined },
    usage: {
      inputTokens: { total: 1000, noCache: 1000, cacheRead: 0, cacheWrite: 0 },
      outputTokens: { total: 50, text: 50, reasoning: 0 },
    },
  };
}
