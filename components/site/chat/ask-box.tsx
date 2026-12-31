"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { CornerDownLeft } from "lucide-react";

import { openChat, tellChat, useChatIsHere, useChatIsUp, useHasTalked, warmWindow } from "@/components/site/chat/open-chat";
import { BOX_QUESTIONS } from "@/lib/chat/commands";
import { cn } from "@/lib/utils";

/**
 * The chat's place on the home page: some questions to pick, and a line that
 * looks like the window's own. A press anywhere else in the box is a press on
 * the line: the window opens out of the box, ready to write in. As the box
 * scrolls away its green square turns into the button in the corner (see dock.ts).
 */
export function AskBox({ open: openTo, className }: { open: "me" | "everyone"; className?: string }) {
  const here = useChatIsHere();
  const up = useChatIsUp();
  const talked = useHasTalked();
  const box = React.useCallback((el: HTMLElement) => {
    tellChat({ box: el });
    return () => tellChat({ box: null });
  }, []);

  if (openTo !== "everyone" && !here) return null;

  // With a conversation in this tab, the way back to it takes the first line.
  const lines: { label: string; question?: string }[] = BOX_QUESTIONS.map((question) => ({ label: question, question }));
  if (talked) lines.splice(0, lines.length, { label: "back to our conversation" }, ...lines.slice(0, 2));

  return (
    <section
      ref={box}
      data-ask-box=""
      // It is the window now. The two fade into each other (globals.css).
      data-away={up || undefined}
      aria-label="Ask me about my work"
      tabIndex={-1}
      onPointerEnter={warmWindow}
      onFocus={warmWindow}
      className={cn(
        "relative rounded-[10px] border border-brand bg-background data-away:border-transparent pt-[18px] font-mono text-[13px] leading-[1.6] text-foreground/80 outline-none",
        className,
      )}
    >
      <span aria-hidden className="absolute -top-2.5 left-3.5 bg-background px-1.5 text-xs leading-5 text-brand">
        glyn.dev/ask
      </span>
      <p className="px-4">
        <strong className="font-medium text-foreground">Ask me about my work.</strong>{" "}
        {"This is an AI that answers as me, from what I've published here."}
      </p>
      <div className="relative z-1 mx-4 mt-2.5 mb-3 flex flex-col">
        {lines.map(({ label, question }, i) => (
          <button
            key={label}
            type="button"
            onClick={() => openChat({ question })}
            className="flex min-h-[30px] items-baseline py-1 text-left text-foreground max-lg:py-[11px] hover:text-brand focus-visible:text-brand focus-visible:underline focus-visible:outline-none max-lg:min-h-11"
          >
            <span aria-hidden className="w-[3ch] shrink-0 text-muted-foreground">
              {i + 1}.
            </span>
            {label}
          </button>
        ))}
      </div>
      <button
        type="button"
        data-ask-line=""
        aria-haspopup="dialog"
        // Drawn before this returns: an iPhone's keyboard only comes up for a
        // field that gets the focus during the press.
        onClick={() => flushSync(() => openChat({ write: true }))}
        className="flex h-[52px] w-full cursor-text items-center overflow-hidden rounded-b-[9px] bg-muted text-left text-base text-muted-foreground outline-none after:absolute after:inset-0 hover:text-foreground focus-visible:text-brand focus-visible:underline"
      >
        <b aria-hidden data-ask-key="" className="chat-key size-[52px] shrink-0">
          &gt;
        </b>
        <span className="min-w-0 flex-1 truncate px-3.5 max-[359px]:pr-0 max-[359px]:text-[13px]">ask me about my work</span>
        <CornerDownLeft aria-hidden className="mr-[18px] size-4 shrink-0 text-muted-foreground" />
      </button>
    </section>
  );
}

/** What the page has where the chat isn't: for a visitor, while it is open to the admin alone. */
export function WithoutChat({ children }: { children: React.ReactNode }) {
  return useChatIsHere() ? null : children;
}
