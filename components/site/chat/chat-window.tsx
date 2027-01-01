"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { CornerDownLeft, Maximize2, Minimize2, X } from "lucide-react";

import { Boxed, CardTools, ChatCard, Facts } from "@/components/site/chat/chat-cards";
import { STILL, useFullScreen } from "@/components/site/chat/full-screen";
import { tellChat } from "@/components/site/chat/open-chat";
import { useChat } from "@/components/site/chat/use-chat";
import { Tick } from "@/components/site/experience/proof";
import { Button } from "@/components/ui/button";
import { findPage, findRecord, recordId, technologies, type Catalogue } from "@/lib/chat/catalogue";
import { COMMANDS, FIRST_QUESTIONS } from "@/lib/chat/commands";
import { openedIn, type Line, type Turn } from "@/lib/chat/transcript";
import { useAboveKeyboard } from "@/lib/above-keyboard";
import { useTouchesStayInside } from "@/lib/touch-scroll";
import { useSitePathname } from "@/lib/use-site-pathname";
import { cn } from "@/lib/utils";

/** Where the window takes the whole screen: phones, either way up. The same query as in globals.css. */
const SMALL = "(max-width: 767px), (max-height: 499px)";

function useMedia(query: string) {
  return React.useSyncExternalStore(
    React.useCallback(
      (tell) => {
        const media = window.matchMedia(query);
        media.addEventListener("change", tell);
        return () => media.removeEventListener("change", tell);
      },
      [query],
    ),
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Leaves the focus where it is, and with it a phone's keyboard. */
const stay = (event: React.MouseEvent) => event.preventDefault();

/** What the working line says it is doing. */
const DOING = ["Traversing", "Backtesting", "Dropping in", "Reverting to the mean", "Carving"];

/** Something to pick: `run` is asked as it stands, `write` goes in the prompt to be finished. */
type Choice = { key: string; label: string; note?: string } & ({ run: string } | { write: string });

export function ChatWindow({
  open,
  instant,
  question,
  toWrite,
  home,
  model,
  maxLength,
  protect,
  onClose,
}: {
  open: boolean;
  instant: boolean;
  /** Asked as soon as it opens. */
  question?: string;
  /** Opened to write in: on a phone the keyboard comes up with it. */
  toWrite?: boolean;
  /** What the opening comes out of and the closing goes back into: the button, or the home page's box. */
  home: () => { of: "button" | "box"; el: HTMLElement } | undefined;
  model: string;
  maxLength: number;
  protect: boolean;
  onClose: () => void;
}) {
  const pathname = useSitePathname();
  const chat = useChat({ page: pathname, maxLength, protect });
  const { turns, catalogue, failed, working } = chat;

  const small = useMedia(SMALL);
  const [phase, setPhase] = React.useState<"opening" | "open" | "closing">("opening");
  const [draft, setDraft] = React.useState("");
  const [selected, setSelected] = React.useState(0);
  const root = React.useRef<HTMLDivElement>(null);
  const panel = React.useRef<HTMLElement>(null);
  const log = React.useRef<HTMLDivElement>(null);
  const prompt = React.useRef<HTMLDivElement>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const foot = React.useRef<HTMLFormElement>(null);
  /** The empty end of the conversation, as tall as a phone's keyboard. */
  const room = React.useRef<HTMLDivElement>(null);
  /** Shows nothing. Only its height is of use. */
  const page = React.useRef<HTMLSpanElement>(null);
  /** Whether what is being said is in view, and should stay there. */
  const following = React.useRef(true);

  /** How far down the last question is. */
  const lastAsked = React.useCallback(() => {
    const last = [...(log.current?.querySelectorAll("[data-turn]") ?? [])].at(-1);
    if (!log.current || !last) return 0;
    return last.getBoundingClientRect().top - log.current.getBoundingClientRect().top + log.current.scrollTop - 8;
  }, []);
  /** To the end of the conversation, or the last question if what follows it is taller than the window. */
  const follow = React.useCallback(() => {
    const el = log.current;
    if (el) el.scrollTop = Math.min(el.scrollHeight - el.clientHeight, lastAsked());
  }, [lastAsked]);

  /** Keeps what is being read in its place as the window changes size: the last of it, or the question at the top. */
  const hold = React.useCallback(() => {
    const el = log.current!;
    const top = () => el.getBoundingClientRect().top;
    const read = [...el.querySelectorAll("[data-turn]")].find((turn) => turn.getBoundingClientRect().bottom > top());
    if (following.current || !read) return follow;
    const from = read.getBoundingClientRect().top - top();
    return () => void (el.scrollTop += read.getBoundingClientRect().top - top() - from);
  }, [follow]);
  const { big, sizing, resize, settle } = useFullScreen({ window: panel, line: prompt, foot, list: log }, hold);
  const covers = small || big;

  const keep = React.useRef(() => (following.current ? lastAsked() : undefined));
  useAboveKeyboard(open && small, { window: panel, field: input, foot, list: log, room, page, keep });
  useTouchesStayInside(panel, open && covers);

  /** Tells the opening and closing where the button or the box is, and the prompt, from the window's own edges. */
  const measure = React.useCallback(() => {
    const box = panel.current?.getBoundingClientRect();
    const line = prompt.current?.getBoundingClientRect();
    const edge = panel.current?.clientTop ?? 0;
    const place = home();
    if (!box || !line || !place) return;
    const from = place.el.getBoundingClientRect();
    const text = log.current!.clientWidth;
    const under = foot.current!.offsetHeight - prompt.current!.offsetTop - prompt.current!.offsetHeight;
    // All of it is read before any of it is set, which starts the opening.
    const set = (name: string, value: number) => panel.current!.style.setProperty(name, `${Math.round(value)}px`);
    panel.current!.dataset.from = place.of;
    set("--e", box.right - from.right);
    set("--f", box.bottom - from.bottom);
    set("--w", from.width);
    set("--h", from.height);
    set("--l", line.left - box.left);
    set("--r", box.right - line.right);
    // Without the keyboard, which globals.css adds.
    set("--b", under + edge);
    // Its text keeps this width as the window changes size, or it would wrap anew in every frame.
    set("--c", text);
    set("--u", under);
    // The window hangs from its right edge, and from the top on a phone or the bottom elsewhere.
    set("--x", from.right - box.right);
    set("--y", window.matchMedia(SMALL).matches ? from.top - box.top : from.bottom - box.bottom);
  }, [home]);

  /**
   * Puts the cursor in the prompt, but not on a phone unless it is `toWrite`:
   * its keyboard would cover the questions to tap. Never on a tablet, where the
   * keyboard would cover the prompt too, and only a tap on it slides it clear.
   */
  const ready = React.useCallback((toWrite = false) => {
    const touch = window.matchMedia("(pointer: coarse)").matches && !(toWrite && window.matchMedia(SMALL).matches);
    (touch ? panel : input).current?.focus({ preventScroll: true });
  }, []);

  // Opening, in the order it has to happen: place it, then put the cursor in it.
  const [wasOpen, setWasOpen] = React.useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setPhase(instant || window.matchMedia(STILL).matches ? "open" : "opening");
  }
  React.useLayoutEffect(() => {
    if (!open) return;
    measure();
    follow();
    if (!instant || window.matchMedia("(pointer: coarse)").matches) ready(toWrite);
  }, [open, instant, toWrite, measure, follow, ready]);

  React.useLayoutEffect(() => {
    tellChat({ up: open && phase !== "closing" });
    return () => tellChat({ up: false });
  }, [open, phase]);
  // The box offers the way back to a conversation. It changes while it is out of sight.
  const talked = turns.length > 0;
  React.useEffect(() => {
    if (open && phase === "open") tellChat({});
  }, [open, phase, talked]);

  // The keyboard goes as the window does, not once it has gone.
  React.useLayoutEffect(() => {
    if (phase === "closing" && small) input.current?.blur();
  }, [phase, small]);
  const close = React.useCallback(() => {
    if (window.matchMedia(STILL).matches) {
      onClose();
      return;
    }
    settle();
    measure();
    setPhase("closing");
  }, [measure, settle, onClose]);

  // Another page came behind it, by Back or the search: out of its way.
  const [behind, setBehind] = React.useState(pathname);
  React.useEffect(() => {
    if (behind === pathname) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- closing measures the page that has just come
    setBehind(pathname);
    if (!open || !covers || phase === "closing") return;
    if (small) close();
    else resize(false);
  }, [behind, pathname, open, covers, phase, small, close, resize]);

  // Covering the page means the page behind it is out of reach.
  React.useEffect(() => {
    if (!open || !covers) return;
    const rest = [...document.body.children].filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== root.current && !el.inert && el.tagName !== "SCRIPT",
    );
    rest.forEach((el) => (el.inert = true));
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = "hidden";
    return () => {
      rest.forEach((el) => (el.inert = false));
      document.documentElement.style.overflow = overflow;
    };
  }, [open, covers]);

  // And out of sight. An iPhone's keyboard is see-through, and the window ends above it.
  React.useLayoutEffect(() => {
    if (!open || !covers || sizing || phase !== "open") return;
    document.documentElement.dataset.chat = "covers";
    return () => void delete document.documentElement.dataset.chat;
  }, [open, covers, sizing, phase]);

  React.useLayoutEffect(() => {
    if (following.current) follow();
  }, [turns, catalogue, follow]);

  function ask(text: string) {
    // One at a time. What is being written stays.
    if (working) return;
    following.current = true;
    setDraft("");
    setSelected(0);
    void chat.ask(text);
    // The question that was picked goes, and the focus would go with it.
    if (document.activeElement !== input.current) ready();
  }

  const asked = React.useRef<string>(undefined);
  React.useEffect(() => {
    if (!open || !question || asked.current === question) return;
    asked.current = question;
    ask(question);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each question it is opened with
  }, [open, question]);
  React.useEffect(() => {
    if (!open) asked.current = undefined;
  }, [open]);

  function write(text: string) {
    setDraft(text);
    setSelected(0);
    input.current?.focus({ preventScroll: true });
  }

  const menu = menuFor(draft, catalogue);
  const last = turns.at(-1);
  const next = last?.next.length ? last.next : last ? [] : FIRST_QUESTIONS;
  const suggestions: Choice[] = working ? [] : next.map((q) => ({ key: q, label: q, run: q }));
  const choices = menu.length > 0 ? menu : draft ? [] : suggestions;
  const at = Math.min(selected, Math.max(0, choices.length - 1));
  const pick = (choice: Choice | undefined) => {
    if (!choice) return;
    if ("run" in choice) ask(choice.run);
    else write(choice.write);
  };

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (working) chat.stop();
      else if (draft) setDraft("");
      else if (big && !small) resize(false);
      else close();
      return;
    }
    if (event.target !== input.current || choices.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setSelected((at + (event.key === "ArrowDown" ? 1 : choices.length - 1)) % choices.length);
      requestAnimationFrame(() => panel.current?.querySelector("[data-selected]")?.scrollIntoView({ block: "nearest" }));
    } else if (event.key === "Tab" && menu.length > 0 && !event.shiftKey) {
      event.preventDefault();
      pick(choices[at]);
    } else if (menu.length === 0 && /^[1-9]$/.test(event.key) && choices[Number(event.key) - 1]) {
      event.preventDefault();
      pick(choices[Number(event.key) - 1]);
    }
  }

  const opened = openedIn(turns);
  const tools = React.useMemo(
    () => ({
      run: ask,
      onLeave: () => {
        if (small) close();
        else resize(false);
      },
      failed,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ask is new each time only because the conversation is
    [small, close, resize, failed, turns, catalogue],
  );

  if (!open) return null;
  const where = pathname === "/" ? "~" : `~${pathname}`;
  return createPortal(
    <div ref={root} className="chat-root print:hidden">
      <span ref={page} aria-hidden className="pointer-events-none invisible fixed inset-y-0 left-0" />
      <section
        ref={panel}
        role="dialog"
        aria-label="Ask glyn.dev"
        aria-modal={covers || undefined}
        tabIndex={-1}
        data-big={big || undefined}
        data-phase={phase}
        onAnimationEnd={(event) => {
          if (event.target !== panel.current) return;
          if (phase === "closing") onClose();
          else setPhase("open");
        }}
        onKeyDown={onKeyDown}
        className="chat-window fixed z-50 flex overflow-clip bg-background font-mono text-[13px] leading-[1.6] text-foreground/80 outline-none"
      >
        <span aria-hidden className="chat-morph">
          <b>&gt;</b>ask glyn.dev
        </span>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex min-h-11 shrink-0 items-center justify-between border-b border-border pr-1 pl-4">
            <h2 className="text-xs text-muted-foreground">
              <span aria-hidden className="text-brand">
                ${" "}
              </span>
              ask glyn.dev
            </h2>
            <div className="flex items-center">
              {small ? null : (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={big ? "Smaller window" : "Full screen"}
                  onClick={() => resize(!big)}
                  className="size-9 text-muted-foreground"
                >
                  {big ? <Minimize2 /> : <Maximize2 />}
                </Button>
              )}
              <Button variant="ghost" size="icon" aria-label="Close" onClick={close} className="size-9 max-md:size-11">
                <X />
              </Button>
            </div>
          </header>

          <div
            ref={log}
            role="log"
            aria-label="Conversation"
            tabIndex={-1}
            // Scrolling by hand stops it following until the next question.
            onWheel={() => (following.current = false)}
            onPointerDown={() => (following.current = false)}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none"
          >
            <CardTools value={tools}>
              <div className="chat-column flex flex-col gap-3.5 p-4 pb-5">
                <Welcome where={where} />
                {turns.map((turn, i) => (
                  <TurnLines
                    key={turn.id}
                    turn={turn}
                    doing={DOING[i % DOING.length]}
                    catalogue={catalogue}
                    model={model}
                    onStop={() => {
                      chat.stop();
                      ready();
                    }}
                  />
                ))}
                {suggestions.length > 0 ? (
                  <Choices
                    label={last ? "Ask next" : "Try one of these"}
                    choices={suggestions}
                    selected={choices === suggestions ? at : -1}
                    onSelect={setSelected}
                    numbered
                    onPick={pick}
                  />
                ) : null}
              </div>
            </CardTools>
            <div ref={room} aria-hidden />
          </div>

          <form
            ref={foot}
            className="chat-foot chat-column relative shrink-0 px-4 pb-1.5 max-md:pb-[max(0.375rem,env(safe-area-inset-bottom))]"
            onSubmit={(event) => {
              event.preventDefault();
              if (menu.length > 0 || !draft.trim()) pick(choices[at]);
              else ask(draft);
            }}
          >
            {menu.length > 0 ? (
              <div
                // A tap here would take the focus, and the keyboard would leave and come back.
                onMouseDown={stay}
                className="absolute inset-x-4 bottom-full max-h-[clamp(5.5rem,calc(100dvh-var(--keys,0px)-9rem),16rem)] overflow-y-auto rounded-t-md border border-foreground/20 bg-card px-3 py-2"
              >
                <Choices label="Commands and pages" hidden choices={menu} selected={at} onSelect={setSelected} onPick={pick} />
              </div>
            ) : null}
            <div
              ref={prompt}
              className="chat-line flex items-center gap-[1ch] border-l-2 border-brand bg-muted pl-3 text-base max-[359px]:pl-2"
            >
              <span aria-hidden className="text-brand">
                &gt;
              </span>
              <input
                ref={input}
                aria-label="Your question"
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setSelected(0);
                }}
                maxLength={maxLength}
                placeholder="ask, or / for commands"
                autoComplete="off"
                autoCapitalize="off"
                enterKeyHint="send"
                className="h-12 min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
              />
              {draft.length > maxLength * 0.8 ? (
                <span className="text-xs text-muted-foreground">{maxLength - draft.length}</span>
              ) : null}
              <Button
                type="submit"
                variant="ghost"
                size="icon"
                aria-label="Send"
                disabled={working || (!draft.trim() && choices.length === 0)}
                className="size-11 text-muted-foreground max-[359px]:w-8"
              >
                <CornerDownLeft />
              </Button>
            </div>
            <div className="flex min-h-9 items-center justify-between gap-3 text-xs text-muted-foreground">
              <span className="flex gap-[2ch]" onMouseDown={stay}>
                <button
                  type="button"
                  className="min-h-9 hover:text-brand max-md:min-h-11"
                  onClick={() => {
                    setDraft(draft === "/" ? "" : "/");
                    input.current?.focus({ preventScroll: true });
                  }}
                >
                  / commands
                </button>
                <button
                  type="button"
                  className="min-h-9 hover:text-brand max-md:min-h-11"
                  onClick={() => {
                    setDraft(draft.endsWith("@") ? draft.slice(0, -1) : `${draft}${draft && !draft.endsWith(" ") ? " " : ""}@`);
                    input.current?.focus({ preventScroll: true });
                  }}
                >
                  @ pages
                </button>
                <span className="flex items-center max-md:hidden">↑↓ choose</span>
              </span>
              <span className="min-w-0 truncate">{where}</span>
            </div>
          </form>
        </div>

        {big && !small ? <Session turns={turns} opened={opened} catalogue={catalogue} run={ask} /> : null}
      </section>
    </div>,
    document.body,
  );
}

/** What `/`, `@` and a command that takes a name offer while they are typed. */
function menuFor(draft: string, catalogue: Catalogue | null): Choice[] {
  const has = (text: string, typed: string) => text.toLowerCase().includes(typed.toLowerCase());
  if (/^\/\S*$/.test(draft)) {
    return COMMANDS.filter((c) => c.name.startsWith(draft.toLowerCase())).map(({ name, about }) => ({
      key: name,
      label: name,
      note: about,
      run: name,
    }));
  }
  if (!catalogue) return [];
  const stack = draft.match(/^\/stack (.*)$/i);
  if (stack) {
    return technologies(catalogue)
      .filter((t) => has(t.name, stack[1].trim()))
      .slice(0, 8)
      .map(({ name, count }) => ({
        key: name,
        label: name,
        note: `used in ${count}`,
        run: `/stack ${name}`,
      }));
  }
  const at = draft.match(/(^|\s)@(\S*)$/);
  if (!at) return [];
  return [
    ...catalogue.records.map((r) => ({ id: recordId(r), title: r.title })),
    ...[...catalogue.pages, ...(catalogue.repos ?? [])].map(({ id, title }) => ({ id, title })),
  ]
    .filter((x) => has(x.id, at[2]) || has(x.title, at[2]))
    .slice(0, 8)
    .map(({ id, title }) => ({
      key: id,
      label: title,
      note: id.split("/")[0],
      write: `${draft.slice(0, draft.length - at[2].length)}${id} `,
    }));
}

function Choices({
  label,
  hidden,
  choices,
  selected,
  numbered,
  onSelect,
  onPick,
}: {
  label: string;
  hidden?: boolean;
  choices: Choice[];
  /** The one that Enter takes, or -1 while Enter does something else. */
  selected: number;
  numbered?: boolean;
  onSelect: (index: number) => void;
  onPick: (choice: Choice) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-col">
      {hidden ? null : <span className="text-muted-foreground">{label}</span>}
      {choices.map((choice, i) => (
        <button
          key={choice.key}
          type="button"
          onClick={() => onPick(choice)}
          // The arrow keys, the mouse and Tab all move the one marker. Only a
          // mouse that moves: the list can also scroll by under a still one.
          onMouseMove={selected < 0 || i === selected ? undefined : () => onSelect(i)}
          onFocus={selected < 0 ? undefined : () => onSelect(i)}
          data-selected={i === selected || undefined}
          className={cn(
            "flex min-h-7 w-full items-center gap-[1ch] text-left text-foreground focus-visible:outline-none data-selected:text-brand max-md:min-h-11",
            selected < 0 && "hover:text-brand focus-visible:text-brand",
          )}
        >
          {numbered ? (
            <span className="min-w-0 wrap-anywhere">
              <span aria-hidden className="inline-block w-[2ch]">
                {i === selected ? ">" : ""}
              </span>
              {i + 1}. {choice.label}
            </span>
          ) : (
            <>
              <span className="min-w-[12ch] truncate">{choice.label}</span>
              <span className="ml-auto shrink-0 text-muted-foreground">{choice.note}</span>
            </>
          )}
        </button>
      ))}
    </div>
  );
}

function Welcome({ where }: { where: string }) {
  return (
    <Boxed label="glyn.dev/ask" brand className="space-y-2.5">
      <p>
        <strong className="font-medium text-foreground">Ask me about my work.</strong>{" "}
        {"This is an AI that answers as me, Glyn, from what I've published here. It can get things wrong. Questions are saved, so I can see what people ask."}
      </p>
      <Facts
        rows={[
          ["page", where],
          ["access", "read-only, published pages and public code"],
        ]}
      />
    </Boxed>
  );
}

const Elbow = () => <span aria-hidden className="mt-0.5 mr-2.5 ml-[3px] size-[9px] shrink-0 border-b border-l border-muted-foreground" />;

const Dot = ({ brand }: { brand?: boolean }) => (
  <span aria-hidden className={cn("mt-[7px] mr-2.5 size-[7px] shrink-0 rounded-full", brand ? "bg-brand" : "bg-foreground")} />
);

function TurnLines({
  turn,
  doing,
  catalogue,
  model,
  onStop,
}: {
  turn: Turn;
  doing: string;
  catalogue: Catalogue | null;
  model: string;
  onStop: () => void;
}) {
  const opened = turn.lines.flatMap((l) => (l.kind === "step" && l.opened ? [l.tool === "Open" ? "file" : "page"] : []));
  const read = ["page", "file"]
    .map((what) => ({ what, n: opened.filter((o) => o === what).length }))
    .filter(({ n }) => n > 0)
    .map(({ what, n }) => `${n} ${what}${n === 1 ? "" : "s"}`);
  const answered = !turn.working && turn.lines.some((l) => l.kind === "step" || l.kind === "text");
  return (
    <div data-turn="" className="flex flex-col gap-3" aria-busy={turn.working}>
      <p className="mt-1.5 border-l-2 border-brand bg-muted px-3 py-[7px] wrap-break-word text-foreground">
        <span aria-hidden className="text-brand">
          &gt;{" "}
        </span>
        {turn.question}
      </p>
      {turn.lines.map((line, i) => (
        <LineOf key={i} line={line} catalogue={catalogue} />
      ))}
      {turn.working ? (
        <p role="status" className="flex items-baseline gap-[1ch]">
          <span aria-hidden className="chat-spin">
            <span>|/-\</span>
          </span>
          <span className="text-foreground">{doing}…</span>
          <button type="button" onClick={onStop} className="text-muted-foreground hover:text-brand">
            (<span className="max-md:hidden">esc</span>
            <span className="md:hidden">tap</span> to stop)
          </button>
        </p>
      ) : null}
      {answered ? (
        <p className="text-xs text-muted-foreground">
          AI answer, {model}
          {read.length > 0 ? `, read ${read.join(" and ")}` : null}
        </p>
      ) : null}
    </div>
  );
}

function LineOf({ line, catalogue }: { line: Line; catalogue: Catalogue | null }) {
  switch (line.kind) {
    case "step":
      return (
        <div>
          <p className="flex items-start">
            <Dot brand />
            <span className="min-w-0 wrap-anywhere">
              <strong className="font-medium text-foreground">{line.tool}</strong>
              <span className="text-muted-foreground">({line.about})</span>
            </span>
          </p>
          {line.result ? (
            <p className="flex items-start pl-3.5 text-muted-foreground">
              <Elbow />
              <span className="min-w-0 wrap-anywhere">{line.result}</span>
            </p>
          ) : null}
        </div>
      );
    case "text": {
      // It is asked for plain text. Stars that slip through would only be noise.
      const paragraphs = line.text.replaceAll("**", "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
      return paragraphs.length > 0 ? (
        <div className="flex items-start">
          <Dot />
          <div className="min-w-0 space-y-2 wrap-break-word whitespace-pre-line">
            {paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </div>
      ) : null;
    }
    case "card":
      return (
        <div className="pl-[17px] empty:hidden max-md:pl-0">
          <ChatCard of={line.card} catalogue={catalogue} />
        </div>
      );
    case "note":
      return (
        <p className="flex items-start text-muted-foreground">
          <Elbow />
          <span className="min-w-0 wrap-anywhere">{line.text}</span>
        </p>
      );
  }
}

/** Beside the conversation in full screen: what has been opened so far. */
function Session({
  turns,
  opened,
  catalogue,
  run,
}: {
  turns: Turn[];
  opened: string[];
  catalogue: Catalogue | null;
  run: (command: string) => void;
}) {
  return (
    <aside
      aria-label="Session"
      className="flex w-75 shrink-0 flex-col gap-5 overflow-y-auto border-l border-border bg-card p-5"
    >
      <div>
        <h3 className="font-medium text-foreground">Session</h3>
        <p className="text-muted-foreground">
          {turns.length} {turns.length === 1 ? "question" : "questions"}, read-only
        </p>
      </div>
      <div>
        <h3 className="font-medium text-foreground">Records opened</h3>
        {opened.length === 0 ? <p className="text-muted-foreground">None yet</p> : null}
        <ul>
          {opened.map((id) => {
            const found = catalogue && (findRecord(catalogue, id) ?? findPage(catalogue, id));
            if (!found) return null;
            return (
              <li key={id} className="flex items-baseline justify-between gap-3 py-0.5">
                <button
                  type="button"
                  onClick={() => run(`/open ${id}`)}
                  className="min-w-0 truncate text-left hover:text-brand focus-visible:text-brand focus-visible:outline-none"
                >
                  {found.title}
                </button>
                <Tick on={found.links.length > 0} className="shrink-0" />
              </li>
            );
          })}
        </ul>
      </div>
      <div className="mt-auto text-muted-foreground">
        <Facts
          rows={[
            ["/", "commands"],
            ["@", "pages"],
            ["esc", "stop, then close"],
          ]}
        />
      </div>
    </aside>
  );
}
