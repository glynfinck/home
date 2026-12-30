/**
 * What the chat's route streams to its window, a line of JSON at a time. The
 * model names a piece and the site fills it in: a card here is only its kind
 * and the ids of public records, never words the model wrote.
 */
export type Card =
  | { card: "entry"; id: string }
  | { card: "change"; id: string }
  /** No ids: everything a visitor can check. */
  | { card: "proof"; ids: string[] }
  | { card: "stack"; name: string }
  /** Lines of a file in a public repository, as they are there. */
  | { card: "code"; id: string; path: string; from: number; lines: string[]; href: string }
  | { card: "timeline" }
  | { card: "contact" };

export type ChatEvent =
  /** A lookup starting, such as Search("kdb+"), then what came of it. */
  | { type: "step"; id: string; tool: "Search" | "Read" | "Files" | "Open"; about: string }
  | { type: "result"; id: string; text: string; opened?: string }
  | { type: "text"; text: string }
  | { type: "card"; card: Card }
  /** A question it could answer next. */
  | { type: "next"; question: string }
  /** The model is starting its answer over, so what was shown of it goes. */
  | { type: "again" }
  | { type: "end"; outcome: "answered" | "failed" };
