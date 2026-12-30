"use client";

import * as React from "react";

import { SAVED } from "@/components/site/chat/open-chat";
import { CAPTCHA } from "@/lib/chat/captcha";
import type { Catalogue } from "@/lib/chat/catalogue";
import { runCommand } from "@/lib/chat/commands";
import type { ChatEvent } from "@/lib/chat/events";
import { readConversation, withEvent, withNote, type Conversation, type Turn } from "@/lib/chat/transcript";
import { refusalLines } from "@/lib/chat/words";

/** `crypto.randomUUID` needs https, which a phone on the local network hasn't got. */
const newId = () =>
  crypto.randomUUID?.() ??
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16),
  );

const fresh = (): Conversation => ({ id: newId(), turns: [] });

/** Each whole line of a streamed answer, as it arrives. */
async function* events(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const lines = (rest + decoder.decode(value, { stream: true })).split("\n");
    rest = lines.pop()!;
    for (const line of lines) if (line) yield JSON.parse(line) as ChatEvent;
  }
}

/**
 * The conversation: what was asked, what came back, and the answer being
 * written. Only the new question is sent; the site has the rest.
 */
export function useChat({ page, maxLength, protect }: { page: string; maxLength: number; protect: boolean }) {
  const [conversation, setConversation] = React.useState<Conversation>(
    () => readConversation(sessionStorage.getItem(SAVED)) ?? fresh(),
  );
  const [catalogue, setCatalogue] = React.useState<Catalogue | null>(null);
  const [failed, setFailed] = React.useState(false);
  const answering = React.useRef<AbortController | null>(null);

  React.useEffect(() => {
    try {
      sessionStorage.setItem(SAVED, JSON.stringify(conversation));
    } catch {
      // Full, or not allowed. The conversation still works while the page is open.
    }
  }, [conversation]);

  /** The records the cards are drawn from: fetched once, and again after a failure. */
  const loading = React.useRef<Promise<Catalogue | null> | null>(null);
  const load = React.useCallback(() => {
    loading.current ??= fetch("/api/chat/catalogue")
      .then((r) => (r.ok ? (r.json() as Promise<Catalogue>) : null))
      .catch(() => null)
      .then((found) => {
        if (!found) loading.current = null;
        setCatalogue(found);
        setFailed(!found);
        return found;
      });
    return loading.current;
  }, []);
  React.useEffect(() => void load(), [load]);

  // The invisible captcha adds its proof to requests to the chat. Loaded with
  // the window, so a visitor who never opens it never runs it, and waited for
  // before a question goes out, which without its proof would be refused.
  const guard = React.useRef<Promise<void> | null>(null);
  React.useEffect(() => {
    if (!protect) return;
    guard.current ??= import("botid/client/core")
      .then(({ initBotId }) => initBotId({ protect: [{ path: "/api/chat", method: "POST", advancedOptions: CAPTCHA }] }))
      .catch(() => {
        guard.current = null;
      });
  }, [protect]);

  const change = React.useCallback(
    (id: string, to: (turn: Turn) => Turn) =>
      setConversation((c) => ({ ...c, turns: c.turns.map((t) => (t.id === id ? to(t) : t)) })),
    [],
  );

  const working = conversation.turns.at(-1)?.working ?? false;

  const stop = React.useCallback(() => {
    answering.current?.abort();
    answering.current = null;
    setConversation((c) => ({
      ...c,
      turns: c.turns.map((t) => (t.working ? withNote(t, "Stopped. Ask something else.") : t)),
    }));
  }, []);

  async function ask(text: string) {
    const question = text.trim();
    if (!question || working) return;
    if (/^\/clear\b/i.test(question)) {
      setConversation(fresh());
      return;
    }
    const id = newId();
    setConversation((c) => ({
      ...c,
      turns: [...c.turns, { id, question, lines: [], next: [], working: true }],
    }));
    const records = load();
    if (question.startsWith("/")) {
      const lines = runCommand(question, catalogue ?? (await records));
      change(id, (t) => ({ ...t, working: false, lines }));
      return;
    }

    const refused = (reason: string) =>
      change(id, (t) => ({ ...t, working: false, lines: [...t.lines, ...refusalLines(reason, maxLength)] }));
    const control = new AbortController();
    answering.current = control;
    try {
      await guard.current;
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversation: conversation.id, question, page }),
        signal: control.signal,
      });
      if (!response.ok || !response.body) {
        const said = (await response.json().catch(() => null)) as { refused?: string } | null;
        refused(said?.refused ?? (response.status === 429 ? "busy" : "failed"));
        return;
      }
      let ended = false;
      for await (const event of events(response.body)) {
        if (control.signal.aborted) return;
        ended ||= event.type === "end";
        change(id, (t) => withEvent(t, event));
      }
      if (!ended) refused("failed");
    } catch {
      // Stopped on purpose, which `stop` has already said.
      if (!control.signal.aborted) refused(navigator.onLine ? "failed" : "offline");
    } finally {
      if (answering.current === control) answering.current = null;
    }
  }

  return { turns: conversation.turns, catalogue, failed, working, ask, stop };
}
