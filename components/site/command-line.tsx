"use client";

import * as React from "react";

import { TypedText } from "@/components/site/typed-text";
import { cn } from "@/lib/utils";

/** The command typed last, and when that began. */
let typing = { command: "", at: 0 };

/**
 * How long ago `command` began to be typed on the screen before this one. The
 * way to a page can have two loading screens and then the page itself, and
 * typing it again on each would look like a stutter.
 */
function typedFor(command: string): number {
  const ms = performance.now() - typing.at;
  return typing.command === command && ms < 10_000 ? ms : 0;
}

/**
 * A page's shell command: `$ ls research/` on the site, `# ls research` in the
 * admin. One component for both states of a page, so the line drawn while the
 * page loads and the line on the loaded page are the same text in the same
 * place, and the swap between them does not move anything.
 *
 * - `loading` types the command and leaves the caret blinking, which reads as
 *   the command still running. It carries `role="status"` for the whole
 *   loading shell, so the skeleton blocks around it stay silent.
 * - `typed` types it once and drops the caret: a page whose header paints
 *   straight away, with only its list behind a boundary.
 * - `static` is plain text: a page that a loading state always precedes,
 *   which has already typed the line, so typing it again would only repeat
 *   the animation.
 */
export function CommandLine({
  command,
  prompt = "$",
  mode = "static",
  className,
}: {
  command: string;
  prompt?: "$" | "#";
  mode?: "static" | "typed" | "loading";
  className?: string;
}) {
  const loading = mode === "loading";
  const [ago] = React.useState(() => typedFor(command));
  React.useEffect(() => {
    if (mode !== "static" && !typedFor(command)) typing = { command, at: performance.now() };
  }, [mode, command]);
  return (
    <p
      role={loading ? "status" : undefined}
      aria-label={loading ? "Loading" : undefined}
      className={cn(
        "font-mono text-muted-foreground [overflow-wrap:anywhere]",
        className,
      )}
    >
      <span aria-hidden className="text-brand select-none">
        {prompt}{" "}
      </span>
      {mode === "static" ? (
        command
      ) : (
        <TypedText
          text={command}
          caret={loading ? "blink" : "hide"}
          speedMs={22}
          delayMs={(loading ? 40 : 80) - ago}
        />
      )}
    </p>
  );
}
