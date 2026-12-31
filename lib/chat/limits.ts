import "server-only";

import { createHash } from "node:crypto";

import { checkBotId } from "botid/server";

import type { Usage } from "@/lib/chat/answer";
import { CAPTCHA } from "@/lib/chat/captcha";
import { CHAT_MODELS, readChatSettings, type ChatModel, type ChatSettings } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { isBot, isOwnBrowser, visitorOf } from "@/lib/visits";

/**
 * What stands between a visitor and the bill. The route (app/api/chat) runs
 * these in order and calls the AI only when every one has passed. Each fails
 * shut: an error here is a refusal, never a free question.
 */

/** Why a question wasn't taken. The window has words for each (lib/chat/words.ts). */
export type Refusal =
  | "too-long"
  | "closed"
  | "bot"
  | "conversation"
  | "busy"
  | "asker"
  | "day"
  | "month"
  | "failed";

/** The settings as they are now, so switching the chat off works at once. */
export async function currentChatSettings(): Promise<ChatSettings> {
  const { data, error } = await createAdminClient()
    .from("site_settings")
    .select("value")
    .eq("key", "chat")
    .maybeSingle();
  if (error) throw error;
  return readChatSettings(data?.value);
}

/** A script that says so, or says nothing. Free to check, so it comes before the captcha. */
export const saysItIsAScript = (request: Request): boolean => isBot(request.headers.get("user-agent"));

/** What Vercel charges to look at one question, in dollars. */
const captchaCost = () => (process.env.VERCEL ? 0.001 : 0);

/**
 * The invisible captcha: Vercel BotID, on every question. Each look costs
 * money, so the question has to be counted first (takeQuestion). Off Vercel (a
 * laptop, the tests) there is nobody to ask.
 */
export async function passesCaptcha(): Promise<boolean> {
  if (!process.env.VERCEL) return true;
  const verdict = await checkBotId({ advancedOptions: CAPTCHA });
  // When Vercel can't say, there is no verdict here, and the package reads that as a person.
  if (typeof verdict.isBot !== "boolean") throw new Error("The captcha gave no verdict");
  return !verdict.isBot;
}

/**
 * Answers a day for people the captcha takes for a bot: from one address, in
 * all, and in dollars. Company networks can hide what it looks at, so it is
 * sometimes wrong about somebody at work. This is the most a real bot gets.
 */
const DOUBTED = { p_per_asker: 10, p_per_day: 25, p_day_spend: 0.5 };

/** Whether a question the captcha doubts is answered all the same. */
export async function answerAnyway(id: string): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("answer_doubted", { p_id: id, ...DOUBTED });
  if (error) console.error("chat doubt not counted", error.message);
  return data === true;
}

/**
 * The network an address is on. A home or phone is handed a whole /64 of IPv6
 * addresses, so counting them one by one would give it a fresh allowance for
 * each.
 */
export function networkOf(ip: string): string {
  const address = ip.trim().toLowerCase().replace(/^\[|\](:\d+)?$/g, "").replace(/%.*$/, "");
  const v4 = address.match(/(?:^|:)(\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?$/);
  if (v4) return v4[1];
  if (!address.includes(":")) return address;
  const [head, tail] = address.split("::");
  const groups = head ? head.split(":") : [];
  if (tail !== undefined) {
    const after = tail ? tail.split(":") : [];
    while (groups.length + after.length < 8) groups.push("0");
    groups.push(...after);
  }
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/**
 * Who is asking, for counting to a day's allowance. Only the address counts: a
 * script can change what it calls itself with every question. The address
 * isn't stored, and nothing links one day's id to the next's.
 */
export function askerId(ip: string, now = new Date()): string {
  const secret = process.env.VISIT_SALT ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("No secret to scramble addresses with");
  return createHash("sha256")
    .update(`chat|${now.toISOString().slice(0, 10)}|${secret}|${networkOf(ip)}`)
    .digest("hex")
    .slice(0, 24);
}

/** What tokens cost, in dollars. */
export function costOf(model: ChatModel, usage: Usage): number {
  const price = CHAT_MODELS[model];
  return (
    (usage.read * price.read +
      usage.cacheRead * price.cacheRead +
      usage.cacheWrite * price.cacheWrite +
      usage.written * price.write) /
    1_000_000
  );
}

/** Searches, pages and files one answer may use. */
export const MAX_LOOKUPS = 5;

/** Tokens one answer may read in all, and write in all. */
export const MAX_READ = 60_000;
export const MAX_WRITTEN = 2_000;

/** The most an answer can cost, held back while it is being written. */
export const worstCost = (model: ChatModel) =>
  costOf(model, { read: 0, cacheRead: 0, cacheWrite: MAX_READ, written: MAX_WRITTEN * 2 });

/** Questions one visitor may ask in a minute. Nobody reads the answers faster than that. */
const PER_MINUTE = 10;

export type Taken = { id: string } | { refused: Refusal };

/**
 * Where a question comes from, as the visit counts keep it. The site or share
 * link that brought them is looked up from their page views (ask_chat).
 */
export function whereFrom(headers: Headers, mine: boolean) {
  const who = visitorOf(headers);
  return {
    p_visitor: who?.visitor,
    p_country: who?.country ?? undefined,
    p_device: who?.device,
    // The cookie is only good for this: anyone could set it.
    p_mine: mine || isOwnBrowser(headers),
  };
}

/**
 * Counts the question against every limit there is, all at once, and writes it
 * down with where it came from.
 */
export async function takeQuestion(
  asked: { conversation: string; asker: string; page: string; question: string },
  from: ReturnType<typeof whereFrom>,
  settings: ChatSettings,
  mine: boolean,
): Promise<Taken> {
  const { data, error } = await createAdminClient()
    .rpc("ask_chat", {
      p_conversation: asked.conversation,
      p_asker: asked.asker,
      p_page: asked.page,
      p_question: asked.question,
      p_model: settings.model,
      p_reserve: worstCost(settings.model) + captchaCost(),
      p_per_conversation: settings.per_conversation,
      // Trying it out shouldn't lock the admin out of it. The rest still holds.
      p_per_asker: mine ? settings.per_day : settings.per_person,
      p_per_day: settings.per_day,
      p_day_spend: settings.day_spend,
      p_month_spend: settings.month_spend,
      p_per_minute: PER_MINUTE,
      ...from,
    })
    .single();
  if (error) throw error;
  if (data.question_id) return { id: data.question_id };
  return { refused: (data.over_limit as Refusal | null) ?? "failed" };
}

export type Turn = { question: string; answer: string };

/** Turns the chat is reminded of. Older ones cost tokens and rarely matter. */
const TURNS_KEPT = 6;

/**
 * The conversation so far, from what was really asked and answered. The
 * browser's own copy is never sent, so there is no making one up.
 */
export async function earlierTurns(conversation: string): Promise<Turn[]> {
  const { data, error } = await createAdminClient()
    .from("chat_questions")
    .select("question, answer")
    .eq("conversation_id", conversation)
    .eq("outcome", "answered")
    .order("asked_at", { ascending: false })
    .limit(TURNS_KEPT);
  if (error) throw error;
  return data.reverse().map((t) => ({ question: t.question, answer: t.answer ?? "" }));
}

/**
 * A question the captcha stopped, or couldn't look at. It gives back the money
 * held for an answer. A bot's stays on its own address's count, so one address
 * can only be looked at so many times a day, and off the whole site's, so it
 * can't use up everyone's questions.
 */
export async function turnAway(id: string, outcome: "bot" | "failed"): Promise<void> {
  const { error } = await createAdminClient()
    .from("chat_questions")
    .update({ outcome, cost: captchaCost() })
    .eq("id", id);
  if (error) console.error("chat refusal not recorded", error.message);
}

/** What became of a question, and what it really cost. */
export async function recordAnswer(
  id: string,
  model: ChatModel,
  result: { outcome: "answered" | "stopped" | "failed"; answer: string; opened: string[]; usage: Usage },
): Promise<void> {
  const { usage } = result;
  const { error } = await createAdminClient()
    .from("chat_questions")
    .update({
      outcome: result.outcome,
      answer: result.answer || null,
      opened: result.opened,
      tokens_in: usage.read + usage.cacheRead + usage.cacheWrite,
      tokens_out: usage.written,
      cost: Number((costOf(model, usage) + captchaCost()).toFixed(6)),
      answered_at: new Date().toISOString(),
    })
    .eq("id", id);
  // Left as it was, the row still counts the most it could have cost.
  if (error) console.error("chat answer not recorded", error.message);
}
