import { Clamped } from "@/components/admin/clamped";
import { Marked, Source, Trail, whereabouts } from "@/components/admin/visit-parts";
import { Chip } from "@/components/site/chip";
import { readBack } from "@/lib/chat/pieces";
import type { AdminQuestions } from "@/lib/data/visits";
import { formatDateTime } from "@/lib/format";
import { endingOf, sourceOf, wordsOf, type Question } from "@/lib/visit-stats";
import { cn } from "@/lib/utils";

type Conversation = AdminQuestions["conversations"]["rows"][number];

/**
 * One conversation with the chat: how they got here, and each question with
 * its answer. On a laptop the two are side by side, on a phone the first is
 * on top. A question that isn't what was looked for is there faded, so the
 * others still make sense.
 */
export function ConversationCard({
  conversation: { questions, first, trail },
  labels,
  q,
}: {
  conversation: Conversation;
  labels: Map<string, string>;
  q: string;
}) {
  const place = whereabouts(first.country, first.device);
  return (
    <article className="overflow-hidden rounded-xl border border-border/70 bg-card lg:grid lg:grid-cols-[minmax(0,1fr)_17rem]">
      <header className="grid content-start gap-1.5 border-b border-border/70 px-4 py-3 lg:order-last lg:border-b-0 lg:border-l lg:py-4">
        <p className="text-sm font-medium">
          {first.mine ? "You" : <Source source={sourceOf(first)} labels={labels} q={q} />}
        </p>
        {trail.length > 0 ? <Trail pages={trail} q={q} /> : null}
        <p className="font-mono text-xs text-muted-foreground">
          {[formatDateTime(first.asked_at), place].filter(Boolean).join(" · ")}
        </p>
      </header>
      <ol className="divide-y divide-border/50">
        {questions.map((question, i) => (
          <li key={question.id} className={cn("grid gap-1.5 px-4 py-3 lg:py-4", !question.found && "opacity-55")}>
            <p className="flex items-start justify-between gap-3">
              <span className="flex min-w-0 gap-2 font-medium">
                <span aria-hidden className="font-mono text-brand">
                  &gt;
                </span>
                <span className="min-w-0 wrap-anywhere">
                  <Marked text={question.question} q={q} />
                </span>
              </span>
              <EndingChip question={question} />
            </p>
            {question.answer ? <Answer answer={question.answer} q={q} /> : null}
            {i === 0 || question.page !== questions[i - 1].page ? (
              <p className="font-mono text-[11px] text-muted-foreground">
                asked on <Marked text={question.page} q={q} />
              </p>
            ) : null}
          </li>
        ))}
      </ol>
    </article>
  );
}

function Answer({ answer, q }: { answer: string; q: string }) {
  const words = wordsOf(q);
  const holds = words.length > 0 && words.some((word) => answer.toLowerCase().includes(word));
  return (
    <div className="text-sm leading-relaxed text-muted-foreground">
      {/* Open when the search found something in it. */}
      <Clamped key={q} open={holds}>
        {readBack(answer).map((part, i) =>
          "text" in part ? (
            <span key={i} className="wrap-anywhere whitespace-pre-line">
              <Marked text={part.text} q={q} />{" "}
            </span>
          ) : (
            <Chip key={i} className="mx-0.5 align-middle text-muted-foreground">
              {part.card}
            </Chip>
          ),
        )}
      </Clamped>
    </div>
  );
}

const OVER: Record<string, string> = {
  conversation: "conversation full",
  asker: "their daily limit",
  day: "the site's daily limit",
  month: "the month's budget",
  busy: "too fast",
};

/** How it ended, when that isn't simply with an answer. */
function EndingChip({ question }: { question: Question }) {
  const ending = endingOf(question);
  const words =
    ending === "unsure"
      ? "no answer"
      : question.outcome === "limit"
        ? (OVER[question.over_limit ?? ""] ?? "over a limit")
        : question.outcome === "bot"
          ? "bot"
          : question.outcome === "stopped"
            ? "they stopped it"
            : ending === "refused"
              ? "failed"
              : question.outcome === "asked"
                ? "being answered"
                : question.doubted
                  ? "taken for a bot"
                  : null;
  if (!words) return null;
  return (
    <Chip
      className={cn(
        "mt-0.5",
        ending === "answered" ? "text-muted-foreground" : "border-amber-600/40 text-amber-700 dark:border-amber-400/40 dark:text-amber-300",
      )}
    >
      {words}
    </Chip>
  );
}
