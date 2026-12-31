"use client";

import * as React from "react";

import { useDock } from "@/components/site/chat/dock";
import {
  loadWindow,
  onOpenChat,
  tellChat,
  useAskBox,
  useChatWindow,
  warmWindow,
  type Opening,
} from "@/components/site/chat/open-chat";
import { sessionIsAdmin } from "@/lib/actions/session";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** Whether the window was open when the page was left, and whether the button has had its turn. */
const OPEN = "glyn-chat-open";
const SEEN = "glyn-chat-seen";
/** Whether the last check in this browser found the admin. Kept between visits. */
const MINE = "glyn-chat-mine";

const keptIn = (key: string) => (key === MINE ? localStorage : sessionStorage);
const remember = (key: string, value: boolean) => {
  try {
    if (value) keptIn(key).setItem(key, "1");
    else keptIn(key).removeItem(key);
  } catch {
    // Not allowed. It only means the button plays again, or waits for the check.
  }
};
const remembers = (key: string) => {
  try {
    return keptIn(key).getItem(key) === "1";
  } catch {
    return false;
  }
};

/**
 * The visitor chat on every public page: a green button that types itself
 * open, and the window it turns into.
 *
 * It sits between the page and the footer, stuck to the bottom of the screen,
 * so at the end of a page it comes to rest above the footer's links instead
 * of on them. On the home page the chat has a box of its own, and the button
 * takes over as that scrolls away (see dock.ts).
 */
export function Chat({
  open: openTo,
  model,
  maxLength,
  protect,
}: {
  /** `me` shows it to the admin alone. The route checks again. */
  open: "me" | "everyone";
  /** The model's name, for the line under an answer. */
  model: string;
  maxLength: number;
  /** Whether the invisible captcha is there to ask (on Vercel). */
  protect: boolean;
}) {
  const [here, setHere] = React.useState(openTo === "everyone");
  const [open, setOpen] = React.useState(false);
  /** Reopened with the page rather than by a press, so it doesn't play. */
  const [restored, setRestored] = React.useState(false);
  /** From the first opening on, so that the conversation outlives the window. */
  const [used, setUsed] = React.useState(false);
  const [opening, setOpening] = React.useState<Opening>({});
  const ChatWindow = useChatWindow();
  const button = React.useRef<HTMLButtonElement>(null);
  const box = useAskBox();
  useDock(here ? box : null, button, open);

  React.useEffect(() => {
    if (openTo === "everyone") return;
    let gone = false;
    // The check takes a round trip. Going by the last one meanwhile only shows
    // the button sooner: the route checks every question itself.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- what the browser remembers isn't known until it's in the browser
    if (remembers(MINE)) setHere(true);
    // The session is read from this browser first, so a visitor who isn't
    // signed in never sends the question.
    void createClient()
      .auth.getSession()
      .then(({ data }) => (data.session ? sessionIsAdmin() : false))
      .then((mine) => {
        if (gone) return;
        setHere(mine);
        remember(MINE, mine);
      });
    return () => {
      gone = true;
    };
  }, [openTo]);

  const close = React.useCallback(() => {
    setOpen(false);
    remember(OPEN, false);
  }, []);
  const show = React.useCallback(
    (how: Opening = {}) => {
      setOpening(how);
      setUsed(true);
      setRestored(false);
      setOpen(true);
      remember(OPEN, true);
      remember(SEEN, true);
      loadWindow().catch(close);
    },
    [close],
  );

  React.useEffect(() => {
    tellChat({ here });
    if (!here) return;
    if (remembers(OPEN) && window.matchMedia("(min-width: 768px)").matches) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- what the tab remembers isn't known until it's in the browser
      setUsed(true);
      setRestored(true);
      setOpen(true);
      loadWindow().catch(close);
    }
    const stopListening = onOpenChat(show);
    return () => {
      tellChat({ here: false });
      stopListening();
    };
  }, [here, show, close]);

  // Ready before the first tap, which would show nothing while it loads. Once
  // the page itself has had its turn, which is soon where the box is: that is
  // the first thing there to press.
  React.useEffect(() => {
    if (!here) return;
    const timer = setTimeout(warmWindow, box ? 400 : 2000);
    return () => clearTimeout(timer);
  }, [here, box]);

  // It moves when the page opens (it comes that way from the server, or it would
  // be seen whole first) and once more past halfway down, then never again.
  React.useLayoutEffect(() => {
    const el = button.current;
    if (!here || !el || box) return;
    if (remembers(SEEN)) {
      delete el.dataset.play;
      return;
    }
    function onScroll() {
      const room = document.documentElement.scrollHeight - window.innerHeight;
      if (room < window.innerHeight / 2 || window.scrollY < room / 2) return;
      window.removeEventListener("scroll", onScroll);
      remember(SEEN, true);
      for (const animation of el!.getAnimations({ subtree: true })) {
        animation.cancel();
        animation.play();
      }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [here, box]);

  /** What the window opens out of and folds back into: the box while it can be seen, or the button. */
  const home = React.useCallback(() => {
    const el = button.current;
    if (!el) return;
    return box && el.dataset.has !== "true" ? { of: "box" as const, el: box } : { of: "button" as const, el };
  }, [box]);

  // Closed, however that happened: back to where it came from, once that can be seen again.
  React.useEffect(() => {
    if (!open) return;
    return () => {
      const to = home();
      // Not on a phone, where the line would look picked from then on.
      const fine = window.matchMedia("(pointer: fine)").matches;
      const line = to?.of === "box" && fine ? to.el.querySelector<HTMLElement>("[data-ask-line]") : null;
      requestAnimationFrame(() => (line ?? to?.el)?.focus({ preventScroll: true }));
    };
  }, [open, home]);

  if (!here) return null;
  return (
    <>
      <div className="pointer-events-none sticky bottom-2 z-40 h-0 max-md:bottom-6 print:hidden">
        <button
          ref={button}
          type="button"
          aria-label="Ask glyn.dev"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => show()}
          onPointerEnter={warmWindow}
          data-chat-button=""
          data-play=""
          // Hidden, not gone, while the window is up: the window opens from
          // where it is and folds back into it.
          className={cn("chat-button pointer-events-auto absolute right-5 bottom-1 md:right-6 md:bottom-4", open && "invisible")}
        >
          <b aria-hidden>&gt;</b>
          <span>ask glyn.dev</span>
        </button>
      </div>
      {used && ChatWindow ? (
        // eslint-disable-next-line react-hooks/static-components -- the same one every time, once loaded
        <ChatWindow
          open={open}
          instant={restored}
          question={opening.question}
          toWrite={opening.write}
          home={home}
          model={model}
          maxLength={maxLength}
          protect={protect}
          onClose={close}
        />
      ) : null}
    </>
  );
}
