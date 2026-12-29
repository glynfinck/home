import { useSyncExternalStore } from "react";

/**
 * How the rest of the site reaches the chat: ⌘K asks whether it is on this
 * page for this visitor, and opens it, with a question if there is one.
 */
const EVENT = "open-chat";

let here = false;
const listeners = new Set<() => void>();

export function setChatIsHere(value: boolean) {
  here = value;
  listeners.forEach((tell) => tell());
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

export const useChatIsHere = () => useSyncExternalStore(subscribe, () => here, () => false);

export const openChat = (question?: string) =>
  window.dispatchEvent(new CustomEvent(EVENT, { detail: question?.trim() || undefined }));

export function onOpenChat(run: (question?: string) => void) {
  const listen = (event: Event) => run((event as CustomEvent<string | undefined>).detail);
  window.addEventListener(EVENT, listen);
  return () => window.removeEventListener(EVENT, listen);
}
