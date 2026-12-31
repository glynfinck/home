import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { adminClient } from "../helpers/supabase";

// The captcha costs money for every question it looks at, so what matters is
// that nobody can make it look more often than the limits allow. Vercel isn't
// there to ask in a test, so a stand-in gives the verdict; the route and the
// counting are the real ones.

const { checkBotId, answerQuestion } = vi.hoisted(() => ({ checkBotId: vi.fn(), answerQuestion: vi.fn() }));
vi.mock("botid/server", () => ({ checkBotId }));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/lib/actions/guard", () => ({ allowed: async () => false }));
vi.mock("@/lib/chat/library", () => ({ getLibrary: async () => [] }));
vi.mock("@/lib/chat/code", () => ({ repoCode: {} }));
vi.mock("@/lib/chat/answer", () => ({ answerQuestion }));

import { POST } from "@/app/api/chat/route";
import { askerId } from "@/lib/chat/limits";

const db = adminClient();
const nobody = "00000000-0000-0000-0000-000000000000";
const clear = async () => void (await db.from("chat_questions").delete().neq("id", nobody));
const set = async (value: Record<string, unknown>) => {
  const { error } = await db.from("site_settings").upsert({ key: "chat", value });
  if (error) throw error;
};
const rows = async () => {
  const { data, error } = await db.from("chat_questions").select("outcome, cost, answer").order("asked_at");
  if (error) throw error;
  return data;
};

const ask = async (address = "203.0.113.20") => {
  const body = JSON.stringify({ conversation: randomUUID(), question: "robotics", page: "/" });
  const response = await POST(
    new Request("https://glyn.dev/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": String(body.length),
        "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1",
        "X-Forwarded-For": address,
      },
      body,
    }),
  );
  const text = await response.text();
  return response.ok ? "answered" : (JSON.parse(text) as { refused: string }).refused;
};

/** Questions already answered today though the captcha doubted them: from the address `ask` uses, or from others. */
async function doubted({ asker = 0, others = 0, cost = 0.001 }: { asker?: number; others?: number; cost?: number }) {
  const row = (from: string) => ({
    conversation_id: randomUUID(),
    asker: from,
    question: "earlier",
    model: "none",
    outcome: "answered",
    doubted: true,
    cost,
    // Not in the last minute, which has a limit of its own.
    asked_at: new Date(Math.max(Date.now() - 120_000, new Date().setUTCHours(0, 0, 0, 0))).toISOString(),
  });
  const { error } = await db.from("chat_questions").insert([
    ...Array.from({ length: asker }, () => row(askerId("203.0.113.20"))),
    ...Array.from({ length: others }, (_, i) => row(`other-${i}`)),
  ]);
  if (error) throw error;
}

let before: unknown;
beforeAll(async () => {
  before = (await db.from("site_settings").select("value").eq("key", "chat").maybeSingle()).data?.value;
  vi.stubEnv("VERCEL", "1");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
beforeEach(async () => {
  await clear();
  await set({ open: "everyone" });
  checkBotId.mockReset().mockResolvedValue({ isBot: false });
  answerQuestion.mockReset().mockResolvedValue({
    outcome: "answered",
    answer: "Yes.",
    opened: [],
    usage: { read: 1000, cacheRead: 0, cacheWrite: 0, written: 0 },
  });
});
afterAll(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await clear();
  await set((before as Record<string, unknown>) ?? { open: "me" });
});

describe("the captcha", () => {
  it("looks closely at every question, and its price is part of the cost", async () => {
    expect(await ask()).toBe("answered");
    expect(checkBotId).toHaveBeenCalledWith({ advancedOptions: { checkLevel: "deepAnalysis" } });
    expect(await rows()).toEqual([{ outcome: "answered", cost: 0.003, answer: "Yes." }]);
  });

  it("answers a few of the questions it doubts, since a work network can hide a person", async () => {
    checkBotId.mockResolvedValue({ isBot: true });
    expect(await ask()).toBe("answered");
    const { data } = await db.from("chat_questions").select("outcome, doubted");
    expect(data).toEqual([{ outcome: "answered", doubted: true }]);
  });

  it("then stops a bot before the AI is asked, and gives back the money held for an answer", async () => {
    checkBotId.mockResolvedValue({ isBot: true });
    await doubted({ asker: 10 });
    answerQuestion.mockClear();
    expect(await ask()).toBe("bot");
    expect(answerQuestion).not.toHaveBeenCalled();
    expect((await rows()).at(-1)).toEqual({ outcome: "bot", cost: 0.001, answer: null });
    // Someone else has their own.
    expect(await ask("203.0.113.21")).toBe("answered");
  });

  it("doubts only so many in all, and for only so much money", async () => {
    checkBotId.mockResolvedValue({ isBot: true });
    await doubted({ others: 25 });
    expect(await ask()).toBe("bot");
    await clear();
    await doubted({ others: 2, cost: 0.25 });
    expect(await ask()).toBe("bot");
    // Nobody who passes is held back by it.
    checkBotId.mockResolvedValue({ isBot: false });
    expect(await ask()).toBe("answered");
  });

  it("is only asked about one address so many times", async () => {
    await set({ open: "everyone", per_person: 3 });
    checkBotId.mockResolvedValue({ isBot: true });
    await doubted({ others: 25 });
    const said: string[] = [];
    for (let i = 0; i < 6; i++) said.push(await ask());
    expect(said).toEqual(["bot", "bot", "bot", "asker", "asker", "asker"]);
    expect(checkBotId).toHaveBeenCalledTimes(3);
  });

  it("doesn't let bots use up everyone else's questions", async () => {
    await set({ open: "everyone", per_day: 27 });
    checkBotId.mockResolvedValue({ isBot: true });
    await doubted({ others: 25 });
    for (let i = 0; i < 4; i++) expect(await ask(`203.0.113.${30 + i}`)).toBe("bot");
    checkBotId.mockResolvedValue({ isBot: false });
    expect(await ask("203.0.113.40")).toBe("answered");
    expect(await ask("203.0.113.41")).toBe("answered");
    expect(await ask("203.0.113.42")).toBe("day");
  });

  it("refuses when Vercel can't say, and gives back the money too", async () => {
    checkBotId.mockRejectedValueOnce(new Error("unreachable"));
    expect(await ask()).toBe("failed");
    // What the package makes of an error from Vercel.
    checkBotId.mockResolvedValueOnce({ isBot: undefined, isHuman: true });
    expect(await ask()).toBe("failed");
    expect(answerQuestion).not.toHaveBeenCalled();
    expect(await rows()).toEqual([
      { outcome: "failed", cost: 0.001, answer: null },
      { outcome: "failed", cost: 0.001, answer: null },
    ]);
  });
});
