import type { Card, ChatEvent } from "@/lib/chat/events";
import type { Source } from "@/lib/chat/library";
import type { OpenFile } from "@/lib/chat/lookups";

/**
 * Reads the model's answer as it streams in. Text passes straight through. A
 * line that starts with `::` names a piece for the site to draw, and is held
 * back until it is whole and checked: a card may only show something the chat
 * has looked at, and it can't carry any words.
 */
export const MAX_CARDS = 3;
export const MAX_NEXT = 3;
/** Lines of code one piece may show, and how much of each. */
export const MAX_CODE_LINES = 16;
const MAX_CODE_WIDTH = 200;

/** `::entry experience/jonz` */
const PIECE = /^::(\w+)[ \t]*(.*)$/;

/** The ids earlier answers' cards named, which were checked when they were made. */
export const idsNamed = (answer: string): string[] =>
  answer.split("\n").flatMap((line) => line.match(PIECE)?.[2].split(/[\s,]+/).filter(Boolean) ?? []);

export class AnswerReader {
  private line = "";
  private passed = 0;
  private cards = 0;
  private nexts = 0;
  /** The answer as it was kept: its text and the pieces that held up. */
  answer = "";

  constructor(
    private readonly library: Source[],
    /** Whether the chat has looked at it, in this answer or an earlier one. */
    private readonly seen: (id: string) => boolean,
    /** A file it opened for this answer. */
    private readonly file: (id: string, path: string) => OpenFile | undefined = () => undefined,
  ) {}

  push(delta: string): ChatEvent[] {
    const events: ChatEvent[] = [];
    const lines = delta.split("\n");
    lines.forEach((part, i) => {
      this.line += part;
      if (i < lines.length - 1) events.push(...this.close("\n"));
    });
    // A line is text once it can no longer turn into a piece.
    if (this.line && !"::".startsWith(this.line) && !this.line.startsWith("::")) events.push(...this.pass(""));
    return joined(events);
  }

  end(): ChatEvent[] {
    return joined(this.close(""));
  }

  private pass(ending: string): ChatEvent[] {
    const text = this.line.slice(this.passed) + ending;
    this.passed = this.line.length;
    this.answer += text;
    return text ? [{ type: "text", text }] : [];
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
    const event = this.piece(piece[1].toLowerCase(), piece[2].trim());
    if (event) this.answer += `${piece[0].trim()}${ending}`;
    return event ? [event] : [];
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
      case "contact":
        return { card: kind };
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
