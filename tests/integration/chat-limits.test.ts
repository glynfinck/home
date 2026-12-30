import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { adminClient } from "../helpers/supabase";

// What a question is counted against (ask_chat). The chat asks for an answer
// only when this hands back a row, so this is what caps the bill.

const db = adminClient();
const nobody = "00000000-0000-0000-0000-000000000000";
const clear = async () => void (await db.from("chat_questions").delete().neq("id", nobody));

const LIMITS = {
  p_reserve: 0.1,
  p_per_conversation: 100,
  p_per_asker: 100,
  p_per_day: 100,
  p_day_spend: 100,
  p_month_spend: 100,
  p_per_minute: 100,
};
type Limits = typeof LIMITS;

const ask = async (limits: Partial<Limits> = {}, who: { conversation?: string; asker?: string } = {}) => {
  const { data, error } = await db
    .rpc("ask_chat", {
      p_conversation: who.conversation ?? randomUUID(),
      p_asker: who.asker ?? randomUUID(),
      p_page: "/",
      p_question: "hello",
      p_model: "test",
      ...LIMITS,
      ...limits,
    })
    .single<{ question_id: string | null; over_limit: string | null }>();
  if (error) throw error;
  return data;
};
/** A question asked some days ago. */
const past = async (days: number, over: Record<string, unknown> = {}) => {
  const { error } = await db.from("chat_questions").insert({
    conversation_id: randomUUID(),
    asker: "someone",
    question: "before",
    model: "test",
    cost: 1,
    asked_at: new Date(Date.now() - days * 86_400_000).toISOString(),
    ...over,
  });
  if (error) throw error;
};
const count = async () => (await db.from("chat_questions").select("*", { head: true, count: "exact" })).count;

beforeAll(clear);
beforeEach(clear);
afterAll(clear);

describe("ask_chat", () => {
  it("takes a question and holds back the most it can cost", async () => {
    const { question_id, over_limit } = await ask();
    expect(over_limit).toBeNull();
    const { data } = await db.from("chat_questions").select("outcome, cost, question").eq("id", question_id!).single();
    expect(data).toEqual({ outcome: "asked", cost: 0.1, question: "hello" });
  });

  it("stops a conversation, a visitor and the whole site at their own numbers", async () => {
    const [conversation, asker] = [randomUUID(), "visitor"];
    const limits = { p_per_conversation: 2, p_per_asker: 3, p_per_day: 4 };
    await ask(limits, { conversation, asker });
    await ask(limits, { conversation, asker });
    expect((await ask(limits, { conversation, asker })).over_limit).toBe("conversation");
    expect((await ask(limits, { asker })).over_limit).toBeNull();
    expect((await ask(limits, { asker })).over_limit).toBe("asker");
    expect((await ask(limits)).over_limit).toBeNull();
    expect((await ask(limits)).over_limit).toBe("day");
    // The ones it refused left nothing behind.
    expect(await count()).toBe(4);
  });

  it("slows down a visitor who asks faster than anyone could read, and only them", async () => {
    const [asker, limits] = ["visitor", { p_per_minute: 3 }];
    const same = await Promise.all(Array.from({ length: 8 }, () => ask(limits, { asker })));
    expect(same.filter((a) => a.question_id)).toHaveLength(3);
    expect(same.filter((a) => a.over_limit === "busy")).toHaveLength(5);
    expect((await ask(limits)).over_limit).toBeNull();
    // A limit that lasts longer is the one to hear about.
    expect((await ask({ ...limits, p_per_asker: 3 }, { asker })).over_limit).toBe("asker");
    // A minute later there is room again.
    await db.from("chat_questions").update({ asked_at: new Date(Date.now() - 61_000).toISOString() }).eq("asker", asker);
    expect((await ask(limits, { asker })).over_limit).toBeNull();
  });

  it("lets ten a minute through when it isn't told how many", async () => {
    // As the app that is live while the migration runs calls it.
    const all = await Promise.all(Array.from({ length: 12 }, () => ask({ p_per_minute: undefined }, { asker: "visitor" })));
    expect(all.filter((a) => a.question_id)).toHaveLength(10);
  });

  it("never spends past the day's or the month's money", async () => {
    expect((await ask({ p_day_spend: 0.15 })).over_limit).toBeNull();
    expect((await ask({ p_day_spend: 0.15 })).over_limit).toBe("day");
    await past(10, { cost: 5 });
    expect((await ask({ p_day_spend: 0.3, p_month_spend: 6 })).over_limit).toBeNull();
    expect((await ask({ p_month_spend: 5.2 })).over_limit).toBe("month");
  });

  it("lets only as many through as there is room for, however many ask at once", async () => {
    const answers = await Promise.all(Array.from({ length: 12 }, () => ask({ p_day_spend: 0.35 })));
    expect(answers.filter((a) => a.question_id)).toHaveLength(3);
    expect(await count()).toBe(3);
    await clear();
    const asker = "one visitor";
    const same = await Promise.all(Array.from({ length: 12 }, () => ask({ p_per_asker: 5 }, { asker })));
    expect(same.filter((a) => a.question_id)).toHaveLength(5);
  });

  it("starts the day's numbers again at midnight UTC", async () => {
    const asker = "visitor";
    const midnight = new Date(new Date().toISOString().slice(0, 10)).getTime();
    await past(0, { asker, asked_at: new Date(midnight - 1000).toISOString() });
    expect((await ask({ p_per_asker: 1, p_per_day: 1, p_day_spend: 0.1 }, { asker })).over_limit).toBeNull();
    expect((await ask({ p_per_asker: 1 }, { asker })).over_limit).toBe("asker");
  });

  it("forgets every question after 30 days", async () => {
    await past(31);
    await past(29);
    await ask();
    const { data } = await db.from("chat_questions").select("asked_at").eq("question", "before");
    expect(data).toHaveLength(1);
  });
});
