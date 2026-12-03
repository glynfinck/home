import { milestoneId } from "@/lib/about-timeline";

/**
 * `<Milestone when="Sep 2017">Built [CALVIN](/projects/calvin)</Milestone>`
 * in the About text is one entry on its timeline, written where it belongs in
 * the story. The page collects them in order and draws the timeline beside
 * the text from them (`readMilestones`), lighting each as the reader reaches
 * its spot. On a laptop the tag itself takes no space; on a phone, where the
 * timeline is not beside the text, it shows the date and text on the rail.
 *
 * Write it on its own line, between paragraphs. `n` is added by the page so
 * each one has its own id; leave it out.
 *
 * Server-safe (no hooks, no icons), so the admin preview can use it as is.
 */
export function Milestone({
  when,
  n,
  children,
}: {
  when: string;
  n?: number | string;
  children?: React.ReactNode;
}) {
  return (
    <span
      id={milestoneId(when, n)}
      data-milestone
      data-when={when}
      className="about-when not-prose relative mt-10 mb-5 block scroll-mt-28 text-muted-foreground first:mt-0 lg:m-0 lg:h-0 lg:scroll-mt-24 [&+&]:mt-4 lg:[&+&]:mt-0"
    >
      <span className="block font-mono text-xs lg:hidden in-data-[state=now]:text-brand">
        {when}
      </span>
      <span
        data-milestone-text
        className="mt-0.5 block text-[0.85rem] leading-snug lg:hidden [&_a]:underline [&_a]:decoration-border [&_a]:underline-offset-2"
      >
        {children}
      </span>
    </span>
  );
}
