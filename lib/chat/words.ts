import type { Line } from "@/lib/chat/transcript";

/**
 * What the chat says when the site doesn't have the answer, always in the same
 * words. The model only names what is missing (`::unknown`, lib/chat/pieces.ts).
 */
export const unsure = (about = "that"): string =>
  `I haven't written about ${about} here, so I'd rather not guess. That's one to ask me directly.`;

/** What the window says when a question isn't taken, by the reason the route gives. */
const REFUSALS: Record<string, { text: string; contact?: boolean }> = {
  closed: { text: "The chat is closed right now.", contact: true },
  bot: { text: "The chat can't tell that you're a person, which happens on some work networks. Try another network, or write to me.", contact: true },
  conversation: { text: "This conversation is full. Type /clear to start a new one." },
  asker: { text: "That was your last question for today. The count starts again at midnight UTC.", contact: true },
  day: { text: "The chat has reached its limit for today. It opens again at midnight UTC.", contact: true },
  month: { text: "The chat has used up its budget for now.", contact: true },
  busy: { text: "That's a lot of questions at once. Wait a minute and ask again." },
  offline: { text: "The site can't be reached. Check your connection and ask again." },
  failed: { text: "Something went wrong and the question wasn't answered. Ask again." },
};

export function refusalLines(reason: string, maxLength: number): Line[] {
  if (reason === "too-long") return [{ kind: "note", text: `That's too long. Keep it under ${maxLength} characters.` }];
  const { text, contact } = REFUSALS[reason] ?? REFUSALS.failed;
  return [
    { kind: "note", text: contact ? `${text} Every record is still here: type /experience.` : text },
    ...(contact ? [{ kind: "card" as const, card: { card: "contact" as const } }] : []),
  ];
}
