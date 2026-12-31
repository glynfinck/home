"use client";

import * as React from "react";
import { CornerDownLeft } from "lucide-react";

import { loadWindow, openChat, tellChat, useChatIsHere, useChatIsUp, useHasTalked } from "@/components/site/chat/open-chat";
import { Button } from "@/components/ui/button";
import { BOX_QUESTIONS } from "@/lib/chat/commands";
import { cn } from "@/lib/utils";

/**
 * The chat's place on the home page: some questions to pick and a line to
 * write one in. Sending it opens the window out of the box. As the box
 * scrolls away its green square turns into the button in the corner (see dock.ts).
 */
export function AskBox({
  open: openTo,
  maxLength,
  className,
}: {
  open: "me" | "everyone";
  maxLength: number;
  className?: string;
}) {
  const here = useChatIsHere();
  const up = useChatIsUp();
  const talked = useHasTalked();
  const [text, setText] = React.useState("");
  const box = React.useCallback((el: HTMLElement) => {
    tellChat({ box: el });
    return () => tellChat({ box: null });
  }, []);

  if (openTo !== "everyone" && !here) return null;

  function ask(question?: string) {
    openChat(question);
    setText("");
  }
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
      onPointerEnter={() => void loadWindow()}
      onFocus={() => void loadWindow()}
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
      <div className="flex flex-col px-4 pt-2.5 pb-3">
        {lines.map(({ label, question }, i) => (
          <button
            key={label}
            type="button"
            onClick={() => ask(question)}
            className="flex min-h-[30px] items-baseline py-1 text-left text-foreground max-lg:py-[11px] hover:text-brand focus-visible:text-brand focus-visible:underline focus-visible:outline-none max-lg:min-h-11"
          >
            <span aria-hidden className="w-[3ch] shrink-0 text-muted-foreground">
              {i + 1}.
            </span>
            {label}
          </button>
        ))}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          ask(text);
        }}
        className="flex h-[52px] items-center overflow-hidden rounded-b-[9px] bg-muted"
      >
        <b aria-hidden data-ask-key="" className="chat-key size-[52px] shrink-0">
          &gt;
        </b>
        <input
          aria-label="Your question"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={maxLength}
          placeholder="ask me about my work"
          autoComplete="off"
          autoCapitalize="off"
          enterKeyHint="send"
          // 16px, or iOS zooms the page in.
          className="h-full min-w-0 flex-1 bg-transparent px-3.5 text-base text-foreground outline-none placeholder:text-muted-foreground"
        />
        <Button type="submit" variant="ghost" size="icon" aria-label="Send" className="mr-1 size-11 text-muted-foreground">
          <CornerDownLeft />
        </Button>
      </form>
    </section>
  );
}

/** What the page has where the chat isn't: for a visitor, while it is open to the admin alone. */
export function WithoutChat({ children }: { children: React.ReactNode }) {
  return useChatIsHere() ? null : children;
}
