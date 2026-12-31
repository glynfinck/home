import { after } from "next/server";
import { z } from "zod";

import { allowed } from "@/lib/actions/guard";
import { answerQuestion } from "@/lib/chat/answer";
import { repoCode } from "@/lib/chat/code";
import type { ChatEvent } from "@/lib/chat/events";
import { getLibrary } from "@/lib/chat/library";
import {
  answerAnyway,
  askerId,
  currentChatSettings,
  earlierTurns,
  passesCaptcha,
  recordAnswer,
  saysItIsAScript,
  takeQuestion,
  turnAway,
  whereFrom,
  type Refusal,
} from "@/lib/chat/limits";
import { chatModel } from "@/lib/chat/model";
import { clientIp, countablePath } from "@/lib/visits";

/** Longer than an answer is allowed to take (lib/chat/answer.ts). */
export const maxDuration = 60;

const bodySchema = z.object({
  conversation: z.uuid(),
  question: z.string().trim().min(1),
  page: z.string().refine(countablePath).catch("/"),
});

/** Room for the longest question the settings allow, in any script, and nothing like a book. */
const MAX_BYTES = 10_000;

const STATUS: Record<Refusal, number> = {
  "too-long": 413,
  closed: 503,
  bot: 403,
  conversation: 429,
  busy: 429,
  asker: 429,
  day: 429,
  month: 429,
  failed: 500,
};

const refuse = (refused: Refusal, status = STATUS[refused]) =>
  Response.json({ refused }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * One question to the visitor chat, answered as a stream of JSON lines
 * (lib/chat/events.ts). The checks run cheapest first and the AI is called
 * only once all of them pass.
 */
export async function POST(request: Request) {
  // Browsers always say how much they are sending.
  const size = Number(request.headers.get("content-length") ?? Infinity);
  if (!(size <= MAX_BYTES)) return refuse("too-long");
  if (request.headers.get("sec-fetch-site") === "cross-site") return refuse("bot");

  try {
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return refuse("failed", 400);
    const { conversation, question, page } = body.data;

    const settings = await currentChatSettings();
    if (settings.open === "off") return refuse("closed");
    if (question.length > settings.question_length) return refuse("too-long");
    const mine = await allowed("settings:write");
    if (settings.open === "me" && !mine) return refuse("closed");
    if (saysItIsAScript(request)) return refuse("bot");

    const taken = await takeQuestion(
      { conversation, asker: askerId(clientIp(request.headers)), page, question },
      whereFrom(request.headers, mine),
      settings,
      mine,
    );
    if ("refused" in taken) return refuse(taken.refused);

    const person = await passesCaptcha().catch(async (error) => {
      await turnAway(taken.id, "failed");
      throw error;
    });
    if (!person && !mine && !(await answerAnyway(taken.id))) {
      await turnAway(taken.id, "bot");
      return refuse("bot");
    }

    const [library, turns] = await Promise.all([getLibrary(), earlierTurns(conversation)]);
    const line = new TextEncoder();
    let finished = () => {};
    // Keeps the function alive until the cost is written down, even when the
    // visitor has gone.
    after(new Promise<void>((resolve) => (finished = resolve)));

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let gone = false;
        const emit = (event: ChatEvent) => {
          if (gone) return;
          try {
            controller.enqueue(line.encode(`${JSON.stringify(event)}\n`));
          } catch {
            gone = true;
          }
        };
        try {
          const result = await answerQuestion(
            { library, code: repoCode, turns, question, page, model: chatModel(settings.model), signal: request.signal },
            emit,
          );
          await recordAnswer(taken.id, settings.model, result);
          if (result.outcome !== "stopped") emit({ type: "end", outcome: result.outcome });
        } catch (error) {
          console.error("chat", error instanceof Error ? error.message : error);
          emit({ type: "end", outcome: "failed" });
        } finally {
          finished();
          if (!gone) {
            try {
              controller.close();
            } catch {
              // The visitor closed it first.
            }
          }
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
      },
    });
  } catch (error) {
    // A check that can't run is a check that hasn't passed.
    console.error("chat", error instanceof Error ? error.message : error);
    return refuse("failed");
  }
}
