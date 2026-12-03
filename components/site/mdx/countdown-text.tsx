/**
 * The words of a `<Countdown>`: "94 days to go", "tomorrow", "today", or
 * "3 days ago". Pure and server-safe, so the admin preview renders it as is;
 * the public `<Countdown>` wraps it and recounts in the reader's browser.
 */

const DAY = 86_400_000;

/** Whole days from `now` to the date (local midnight to midnight). */
export function daysUntil(to: string, now = new Date()) {
  const [y, m, d] = to.split("-").map(Number);
  if (!y || !m || !d) return null;
  const target = Date.UTC(y, m - 1, d);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / DAY);
}

export type CountdownProps = {
  /** The day, as YYYY-MM-DD. */
  to: string;
  /** What is happening, e.g. "the Paris half". Read as "94 days to the Paris half". */
  label?: string;
  /** `inline` (default) sits in a sentence; `block` is a small card. */
  variant?: "inline" | "block";
};

function words(days: number | null, label?: string) {
  if (days === null) return { n: null, rest: "" };
  const what = label ? ` ${label}` : "";
  if (days > 1) return { n: `${days} days`, rest: label ? ` to${what}` : " to go" };
  if (days === 1) return { n: "Tomorrow", rest: what ? `:${what}` : "" };
  if (days === 0) return { n: "Today", rest: what ? `:${what}` : "" };
  const ago = -days;
  return {
    n: `${ago} day${ago === 1 ? "" : "s"} ago`,
    rest: what ? `:${what}` : "",
  };
}

function formatDate(to: string) {
  const [y, m, d] = to.split("-").map(Number);
  if (!y || !m || !d) return to;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function CountdownText({
  to,
  label,
  variant = "inline",
  days,
}: CountdownProps & { days: number | null }) {
  const { n, rest } = words(days, label);
  // Before the browser has counted (server render), show the date.
  if (n === null)
    return (
      <time dateTime={to}>
        {formatDate(to)}
        {label ? `: ${label}` : ""}
      </time>
    );
  if (variant === "block") {
    return (
      <span className="not-prose my-6 flex items-baseline gap-3 rounded-lg border border-border/70 px-4 py-3 font-mono text-sm">
        <span className="text-2xl font-semibold text-brand tabular-nums">
          {days !== null && days > 1 ? days : n}
        </span>
        <span className="text-muted-foreground">
          {days !== null && days > 1 ? `days${rest}` : rest.replace(/^:\s*/, "")}
          <span className="block text-xs">{formatDate(to)}</span>
        </span>
      </span>
    );
  }
  return (
    <time dateTime={to} title={formatDate(to)}>
      <span className="font-medium text-brand tabular-nums">{n}</span>
      {rest}
    </time>
  );
}
