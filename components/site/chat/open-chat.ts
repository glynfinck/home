import { useSyncExternalStore } from "react";

import type { ChatWindow } from "@/components/site/chat/chat-window";

/**
 * How the rest of the site reaches the chat: ⌘K and the home page's box ask
 * whether it is on this page for this visitor, and open it, with a question
 * if there is one, or to write one.
 */
const EVENT = "open-chat";
export type Opening = { question?: string; write?: boolean };

/**
 * `box` is the home page's box, while it is on the page. The chat opens out of
 * it and folds back into it. `up` is while the window is there to stay: not
 * once it is closing, when the box is already back underneath. `window` is the
 * window's code, once loaded.
 */
const state = {
  here: false,
  up: false,
  box: null as HTMLElement | null,
  window: null as typeof ChatWindow | null,
};
const listeners = new Set<() => void>();

export function tellChat(change: Partial<typeof state>) {
  Object.assign(state, change);
  listeners.forEach((tell) => tell());
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

export const useChatIsHere = () => useSyncExternalStore(subscribe, () => state.here, () => false);
export const useChatIsUp = () => useSyncExternalStore(subscribe, () => state.up, () => false);
export const useAskBox = () => useSyncExternalStore(subscribe, () => state.box, () => null);
export const useChatWindow = () => useSyncExternalStore(subscribe, () => state.window, () => null);

/** Where the tab keeps its conversation (use-chat.ts). */
export const SAVED = "glyn-chat";

const hasTurns = () => {
  try {
    return (sessionStorage.getItem(SAVED) ?? "").includes('"turns":[{');
  } catch {
    return false;
  }
};
/** Whether this tab has a conversation to go back to. Looked at again when the window says so. */
export const useHasTalked = () => useSyncExternalStore(subscribe, hasTurns, () => false);

/**
 * The window and all it needs load when someone first opens it, or is about to.
 * Kept here and not in a lazy component: that would draw a moment after the
 * press, and an iPhone's keyboard only comes up during one.
 */
export async function loadWindow() {
  if (state.window) return;
  const { ChatWindow } = await import("@/components/site/chat/chat-window");
  tellChat({ window: ChatWindow });
}
/** The same ahead of time, when it doesn't matter yet if it fails. */
export const warmWindow = () => void loadWindow().catch(() => {});

export const openChat = ({ question, write }: Opening = {}) =>
  window.dispatchEvent(
    new CustomEvent<Opening>(EVENT, {
      // Too late for the keyboard if the window still has to load.
      detail: { question: question?.trim() || undefined, write: write && state.window !== null },
    }),
  );

export function onOpenChat(run: (opening: Opening) => void) {
  const listen = (event: Event) => run((event as CustomEvent<Opening>).detail);
  window.addEventListener(EVENT, listen);
  return () => window.removeEventListener(EVENT, listen);
}
