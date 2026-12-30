import type { Card, ChatEvent } from "@/lib/chat/events";
import type { Source } from "@/lib/chat/library";
import { figuresClaimed } from "@/lib/chat/figures";
import type { OpenFile } from "@/lib/chat/lookups";
import { unsure } from "@/lib/chat/words";

/**
 * Reads the model's answer as it streams in. Text passes a sentence at a time,
 * and a sentence with a number the chat hasn't read anywhere is left out. A
 * line that starts with `::` names a piece for the site to draw, and is held
 * back until it is whole and checked: a card may only show something the chat
 * has looked at, and it can't carry any words.
 */
export const MAX_CARDS = 3;
export const MAX_NEXT = 3;
/** Lines of code one piece may show, and how much of each. */
export const MAX_CODE_LINES = 16;
const MAX_CODE_WIDTH = 200;
/** What `::unknown` may say is missing: a few words. */
const MAX_UNKNOWN = 80;

/** `::entry experience/jonz` */
const PIECE = /^::(\w+)[ \t]*(.*)$/;

/** A sentence and the space after it. */
const SENTENCE = /[\s\S]*?[.!?]["')\]]*\s+/y;

/** The ids earlier answers' cards named, which were checked when they were made. */
export const idsNamed = (answer: string): string[] =>
  answer.split("\n").flatMap((line) => line.match(PIECE)?.[2].split(/[\s,]+/).filter(Boolean) ?? []);

/**
 * A kept answer as someone would read it: its words, with the set reply where
 * it said `::unknown`, and the names of the cards it showed.
 */
export function readBack(answer: string): ({ text: string } | { card: string })[] {
  const parts: ({ text: string } | { card: string })[] = [];
  for (const line of answer.split("\n")) {
    const [, kind, rest] = line.match(PIECE) ?? [];
    if (!kind) {
      const last = parts.at(-1);
      if (last && "text" in last) last.text += `\n${line}`;
      else parts.push({ text: line });
    } else if (kind.toLowerCase() === "unknown") parts.push({ text: unsure(missing(rest)) });
    // `::next` is what it offered to ask next, not part of the answer.
    else if (kind.toLowerCase() !== "next") parts.push({ card: rest.trim() || kind.toLowerCase() });
  }
  return parts
    .map((part) => ("text" in part ? { text: part.text.replaceAll("**", "").replace(/\n{3,}/g, "\n\n").trim() } : part))
    .filter((part) => !("text" in part) || part.text);
}

/** What `::unknown` says is missing, when it fits in the set reply. */
const missing = (about: string): string | undefined => {
  const words = about.trim().replace(/[.!?\s]+$/, "");
  return words && words.length <= MAX_UNKNOWN ? words : undefined;
};

export class AnswerReader {
  private line = "";
  private passed = 0;
  private cards = 0;
  private nexts = 0;
  private contact = false;
  private unsure = false;
  private spoke = false;
  /** The answer as it was kept: its text and the pieces that held up. */
  answer = "";
  /** Numbers that weren't in anything it read. The sentences they were in were left out. */
  readonly madeUp: string[] = [];

  constructor(
    private readonly library: Source[],
    /** Whether the chat has looked at it, in this answer or an earlier one. */
    private readonly seen: (id: string) => boolean,
    /** A file it opened for this answer. */
    private readonly file: (id: string, path: string) => OpenFile | undefined = () => undefined,
    /** Whether a number is in what the chat was given or has read. */
    private readonly read: (figure: string) => boolean = () => true,
  ) {}

  push(delta: string): ChatEvent[] {
    const events: ChatEvent[] = [];
    const lines = delta.split("\n");
    lines.forEach((part, i) => {
      this.line += part;
      if (i < lines.length - 1) events.push(...this.close("\n"));
    });
    // A line is text once it can no longer turn into a piece.
    if (this.line && !"::".startsWith(this.line) && !this.line.startsWith("::")) events.push(...this.pass());
    return joined(events);
  }

  end(): ChatEvent[] {
    return joined([...this.close(""), ...this.instead()]);
  }

  /** The sentences that are whole, or with the end of the line all that is left of it. */
  private pass(ending?: string): ChatEvent[] {
    let text = "";
    while (this.passed < this.line.length) {
      SENTENCE.lastIndex = this.passed;
      const sentence = SENTENCE.exec(this.line)?.[0] ?? (ending === undefined ? null : this.line.slice(this.passed));
      if (sentence === null) break;
      this.passed += sentence.length;
      const madeUp = figuresClaimed(sentence).filter((f) => !this.read(f));
      if (madeUp.length > 0) this.madeUp.push(...madeUp);
      else text += sentence;
    }
    if (text.trim()) this.spoke = true;
    text += ending ?? "";
    this.answer += text;
    return text ? [{ type: "text", text }] : [];
  }

  /** When leaving sentences out has left nothing, it says that it doesn't know. */
  private instead(): ChatEvent[] {
    if (this.spoke || this.madeUp.length === 0) return [];
    this.answer = `::unknown\n${this.answer.trimStart()}`;
    return this.unknown("");
  }

  /** The set reply, with what is missing in it, and how to ask Glyn. Once is enough. */
  private unknown(about: string): ChatEvent[] {
    if (this.unsure) return [];
    this.unsure = this.spoke = true;
    const text: ChatEvent = { type: "text", text: unsure(missing(about)) };
    const card = this.reach();
    return card ? [text, { type: "card", card }] : [text];
  }

  /** How to reach Glyn, once. */
  private reach(): Card | null {
    if (this.contact) return null;
    this.contact = true;
    return { card: "contact" };
  }

  private close(ending: string): ChatEvent[] {
    const piece = this.passed === 0 ? this.line.match(PIECE) : null;
    if (!piece) {
      const events = this.pass(ending);
      this.line = "";
      this.passed = 0;
      return events;
    }
    this.line = "";
    const [kind, rest] = [piece[1].toLowerCase(), piece[2].trim()];
    const before = kind === "unknown" ? [] : this.instead();
    const made = kind === "unknown" ? this.unknown(rest) : [this.piece(kind, rest)].filter((e) => e !== null);
    if (made.length > 0) this.answer += `${piece[0].trim()}${ending}`;
    return [...before, ...made];
  }

  private piece(kind: string, rest: string): ChatEvent | null {
    if (kind === "next") {
      if (!rest || rest.length > 90 || this.nexts >= MAX_NEXT) return null;
      this.nexts += 1;
      return { type: "next", question: rest };
    }
    const card = this.cards < MAX_CARDS ? this.card(kind, rest) : null;
    if (!card) return null;
    this.cards += 1;
    return { type: "card", card };
  }

  private card(kind: string, rest: string): Card | null {
    const ids = rest.split(/[\s,]+/).filter((id) => this.library.some((s) => s.id === id));
    switch (kind) {
      case "entry":
      case "change":
        return ids[0] && this.seen(ids[0]) ? { card: kind, id: ids[0] } : null;
      case "proof":
        // Named ones that aren't there must not turn into "everything".
        return rest && ids.length === 0 ? null : { card: "proof", ids };
      case "stack": {
        const name = rest.toLowerCase();
        // Posts mention a technology. Records and projects used it.
        const used = this.library.filter((s) => s.kind === "record" || s.kind === "project");
        const known = used.flatMap((s) => s.stack).find((w) => w.toLowerCase() === name);
        return known ? { card: "stack", name: known } : null;
      }
      case "code": {
        // The lines come from the file, so what is shown is what is there.
        const [, id, path, first, last] = rest.match(/^(\S+)\s+(.+?)\s+(\d+)(?:\s*-\s*(\d+))?$/) ?? [];
        const file = id && this.file(id, path);
        if (!file) return null;
        const from = Number(first);
        const to = Math.min(Number(last ?? first), from + MAX_CODE_LINES - 1, file.lines.length);
        if (from < 1 || to < from) return null;
        const lines = file.lines.slice(from - 1, to).map((l) => l.replaceAll("\t", "  ").slice(0, MAX_CODE_WIDTH));
        return { card: "code", id, path, from, lines, href: `${file.href}#L${from}-L${to}` };
      }
      case "timeline":
        return { card: kind };
      case "contact":
        return this.reach();
      default:
        return null;
    }
  }
}

/** Neighbouring bits of text as one. */
function joined(events: ChatEvent[]): ChatEvent[] {
  const out: ChatEvent[] = [];
  for (const event of events) {
    const last = out.at(-1);
    if (event.type === "text" && last?.type === "text") out[out.length - 1] = { type: "text", text: last.text + event.text };
    else out.push(event);
  }
  return out;
}
