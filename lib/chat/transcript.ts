import type { Card, ChatEvent } from "@/lib/chat/events";

/** What the window can draw on its own, from the catalogue, with no AI. */
export type LocalCard =
  | { card: "records" }
  | { card: "stacks" }
  | { card: "help" }
  /** One record or page with all it says, opened from a list. */
  | { card: "open"; id: string };

export type Line =
  | { kind: "step"; id: string; tool: string; about: string; result?: string; opened?: string }
  | { kind: "text"; text: string }
  | { kind: "card"; card: Card | LocalCard }
  /** Something the site says for itself: a limit, a stop, a failure. */
  | { kind: "note"; text: string };

export type Turn = {
  id: string;
  question: string;
  lines: Line[];
  /** What to ask next. */
  next: string[];
  working: boolean;
};

/** The turn with one more event of its answer in it. */
export function withEvent(turn: Turn, event: ChatEvent): Turn {
  const { lines } = turn;
  switch (event.type) {
    case "step":
      return { ...turn, lines: [...lines, { kind: "step", id: event.id, tool: event.tool, about: event.about }] };
    case "result":
      return {
        ...turn,
        lines: lines.map((l) =>
          l.kind === "step" && l.id === event.id ? { ...l, result: event.text, opened: event.opened } : l,
        ),
      };
    case "text": {
      const last = lines.at(-1);
      return last?.kind === "text"
        ? { ...turn, lines: [...lines.slice(0, -1), { kind: "text", text: last.text + event.text }] }
        : { ...turn, lines: [...lines, { kind: "text", text: event.text }] };
    }
    case "card":
      return { ...turn, lines: [...lines, { kind: "card", card: event.card }] };
    case "next":
      return { ...turn, next: [...new Set([...turn.next, event.question])] };
    case "again":
      return { ...turn, lines: lines.filter((l) => l.kind === "step"), next: [] };
    case "end":
      return event.outcome === "answered"
        ? { ...turn, working: false }
        : { ...withNote(turn, "The answer didn't come through. Ask again."), next: [turn.question] };
  }
}

export const withNote = (turn: Turn, text: string): Turn => ({
  ...turn,
  working: false,
  lines: [...turn.lines, { kind: "note", text }],
});

/** The records and pages opened so far, in the order they were, each once. */
export const openedIn = (turns: Turn[]): string[] => [
  ...new Set(
    turns.flatMap((t) =>
      t.lines.flatMap((l) => {
        if (l.kind === "step") return l.opened ? [l.opened] : [];
        return l.kind === "card" && l.card.card === "open" ? [l.card.id] : [];
      }),
    ),
  ),
];

const isTurn = (value: unknown): value is Turn => {
  const t = value as Partial<Turn> | null;
  return !!t && typeof t.id === "string" && typeof t.question === "string" && Array.isArray(t.lines) && Array.isArray(t.next);
};

export type Conversation = { id: string; turns: Turn[] };

/** Kept for the tab, so moving between pages or reloading doesn't lose it. */
export function readConversation(saved: string | null): Conversation | null {
  try {
    const value = JSON.parse(saved ?? "null") as Partial<Conversation> | null;
    if (!value || typeof value.id !== "string" || !Array.isArray(value.turns)) return null;
    // An answer the page was closed on isn't coming.
    const turns = value.turns.filter(isTurn).map((t) => (t.working ? withNote(t, "Stopped.") : t));
    return { id: value.id, turns };
  } catch {
    return null;
  }
}
