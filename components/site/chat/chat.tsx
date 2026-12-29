"use client";

import * as React from "react";
import dynamic from "next/dynamic";

import { onOpenChat, setChatIsHere } from "@/components/site/chat/open-chat";
import { sessionIsAdmin } from "@/lib/actions/session";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** The window and all it needs load when someone first opens it. */
const loadWindow = () => import("@/components/site/chat/chat-window").then((m) => m.ChatWindow);
const ChatWindow = dynamic(loadWindow, { ssr: false });

/** Whether the window was open when the page was left, and whether the button has had its turn. */
const OPEN = "glyn-chat-open";
const SEEN = "glyn-chat-seen";

const remember = (key: string, value: boolean) => {
  try {
    if (value) sessionStorage.setItem(key, "1");
    else sessionStorage.removeItem(key);
  } catch {
    // Not allowed. It only means the button plays again.
  }
};
const remembers = (key: string) => {
  try {
    return sessionStorage.getItem(key) === "1";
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
 * of on them.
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
  const [loaded, setLoaded] = React.useState(false);
  const [question, setQuestion] = React.useState<string>();
  const button = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (openTo === "everyone") return;
    let gone = false;
    // The session is read from this browser first, so a visitor who isn't
    // signed in never sends the question.
    void createClient()
      .auth.getSession()
      .then(({ data }) => (data.session ? sessionIsAdmin() : false))
      .then((mine) => {
        if (!gone) setHere(mine);
      });
    return () => {
      gone = true;
    };
  }, [openTo]);

  const show = React.useCallback((ask?: string) => {
    setQuestion(ask);
    setLoaded(true);
    setRestored(false);
    setOpen(true);
    remember(OPEN, true);
    remember(SEEN, true);
  }, []);

  React.useEffect(() => {
    setChatIsHere(here);
    if (!here) return;
    if (remembers(OPEN) && window.matchMedia("(min-width: 768px)").matches) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- what the tab remembers isn't known until it's in the browser
      setLoaded(true);
      setRestored(true);
      setOpen(true);
    }
    const stopListening = onOpenChat(show);
    return () => {
      setChatIsHere(false);
      stopListening();
    };
  }, [here, show]);

  // It moves when the page opens and once more past halfway down, then never again.
  React.useEffect(() => {
    const el = button.current;
    if (!here || !el || remembers(SEEN)) return;
    el.dataset.play = "";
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
  }, [here]);

  const buttonBox = React.useCallback(() => button.current?.getBoundingClientRect(), []);
  const close = React.useCallback(() => {
    setOpen(false);
    remember(OPEN, false);
  }, []);

  // Closed, however that happened: back to the button, once it can be seen again.
  React.useEffect(() => {
    const el = button.current;
    if (open) return () => el?.focus({ preventScroll: true });
  }, [open]);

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
          onPointerEnter={() => void loadWindow()}
          data-chat-button=""
          // Hidden, not gone, while the window is up: the window opens from
          // where it is and folds back into it.
          className={cn("chat-button pointer-events-auto absolute right-5 bottom-1 md:right-6 md:bottom-4", open && "invisible")}
        >
          <b aria-hidden>&gt;</b>
          <span>ask glyn.dev</span>
        </button>
      </div>
      {loaded ? (
        <ChatWindow
          open={open}
          instant={restored}
          question={question}
          buttonBox={buttonBox}
          model={model}
          maxLength={maxLength}
          protect={protect}
          onClose={close}
        />
      ) : null}
    </>
  );
}
