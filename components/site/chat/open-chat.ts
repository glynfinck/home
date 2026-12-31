import { useSyncExternalStore } from "react";

/**
 * How the rest of the site reaches the chat: ⌘K and the home page's box ask
 * whether it is on this page for this visitor, and open it, with a question
 * if there is one.
 */
const EVENT = "open-chat";

/**
 * `box` is the home page's box, while it is on the page. The chat opens out of
 * it and folds back into it. `up` is while the window is there to stay: not
 * once it is closing, when the box is already back underneath.
 */
const state = { here: false, up: false, box: null as HTMLElement | null };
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

/** The window and all it needs load when someone first opens it, or is about to. */
export const loadWindow = () => import("@/components/site/chat/chat-window").then((m) => m.ChatWindow);

export const openChat = (question?: string) =>
  window.dispatchEvent(new CustomEvent(EVENT, { detail: question?.trim() || undefined }));

export function onOpenChat(run: (question?: string) => void) {
  const listen = (event: Event) => run((event as CustomEvent<string | undefined>).detail);
  window.addEventListener(EVENT, listen);
  return () => window.removeEventListener(EVENT, listen);
}
