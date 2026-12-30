import { findPage, findRecord, technologies, usesOf, type Catalogue } from "@/lib/chat/catalogue";
import type { Line } from "@/lib/chat/transcript";

/** What works without the AI. The site answers these itself. */
export const COMMANDS = [
  { name: "/experience", about: "everything I've done" },
  { name: "/proof", about: "what you can check" },
  { name: "/timeline", about: "jobs and degrees" },
  { name: "/stack", about: "where a technology was used" },
  { name: "/contact", about: "reach me" },
  { name: "/clear", about: "start again" },
  { name: "/help", about: "all commands" },
] as const;

/** Shown before anyone has asked anything. */
export const FIRST_QUESTIONS = [
  "what have you built with kdb+?",
  "how do you work with AI agents?",
  "where have you used python?",
  "what can I check for myself?",
];

/** In the box on the home page, where someone may know nothing about me yet. */
export const BOX_QUESTIONS = [
  "how do you work with AI agents?",
  "what have you built with kdb+?",
  "what went wrong with pairs trading?",
];

const card = (of: Extract<Line, { kind: "card" }>["card"]): Line[] => [{ kind: "card", card: of }];

/**
 * The lines a command prints. `/clear` is the window's own. Without the records
 * (they didn't load) there is only help to give.
 */
export function runCommand(text: string, catalogue: Catalogue | null): Line[] {
  const [name, ...rest] = text.trim().split(/\s+/);
  const about = rest.join(" ");
  if (name.toLowerCase() === "/help") return card({ card: "help" });
  if (!catalogue) return [{ kind: "note", text: "The records didn't load. Try again in a moment." }];
  switch (name.toLowerCase()) {
    case "/experience":
      return card({ card: "records" });
    case "/proof":
      return card({ card: "proof", ids: [] });
    case "/timeline":
      return card({ card: "timeline" });
    case "/stack": {
      if (!about) return card({ card: "stacks" });
      if (usesOf(catalogue, about).length > 0) return card({ card: "stack", name: about });
      const near = technologies(catalogue).find((t) => t.name.toLowerCase().includes(about.toLowerCase()));
      return near
        ? card({ card: "stack", name: near.name })
        : [{ kind: "note", text: `Nothing on the site was made with ${about}.` }, ...card({ card: "stacks" })];
    }
    case "/open": {
      const id = about.replace(/^@/, "");
      return findRecord(catalogue, id) || findPage(catalogue, id)
        ? card({ card: "open", id })
        : [{ kind: "note", text: "Nothing on the site has that name." }, ...card({ card: "records" })];
    }
    case "/contact":
      return card({ card: "contact" });
    default:
      return [{ kind: "note", text: `There is no ${name} command.` }, ...card({ card: "help" })];
  }
}
