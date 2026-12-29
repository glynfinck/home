import { Diff, Proof, Tick } from "./bits";

/** Words in the story that have a record behind them. */
export function Claim({ children }: { children?: React.ReactNode }) {
  return <span className="text-foreground underline decoration-brand decoration-2 underline-offset-4">{children}</span>;
}

function Line({ title, when, links, page }: { title: string; when: string; links?: string[]; page?: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-1.5">
      <span className="text-foreground">{title}</span>
      <span className="font-mono text-xs text-muted-foreground">{when}</span>
      <Proof links={links} page={page} />
    </div>
  );
}

const SETS: Record<string, { label: string; check?: boolean; body: React.ReactNode }> = {
  ubc: {
    label: "3 records, 2 you can check",
    check: true,
    body: (
      <>
        <Line title="CALVIN" when="2017" links={["code", "site"]} />
        <Line title="Precision OS" when="2019" page="project page" />
        <Line title="Trashbot" when="2020" links={["code"]} page="project page" />
      </>
    ),
  },
  work: {
    label: "what the AI tools changed",
    body: (
      <>
        <Diff rows={[{ before: "days to investigate a production issue", after: "minutes" }]} />
        <p className="mb-2">Then one tool for every stage of the fix, from reading the ticket to opening the pull request.</p>
        <Proof page="Mirroring the SDLC" />
      </>
    ),
  },
  own: {
    label: "3 records, all of them live",
    check: true,
    body: (
      <>
        <Line title="Jonz" when="Nov 2026" links={["live", "code"]} />
        <Line title="Pub Golf" when="Aug 2026" links={["live", "code"]} />
        <Line title="Graph Editor" when="Jul 2026" links={["live", "code"]} />
      </>
    ),
  },
};

export function Records({ of, open }: { of: string; open?: string }) {
  const s = SETS[of];
  return (
    <details open={Boolean(open)} className="not-prose group -mt-2 mb-7 text-sm leading-relaxed text-muted-foreground">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-md font-mono text-xs outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:min-h-8 [&::-webkit-details-marker]:hidden">
        <span className="text-brand group-open:hidden">+</span>
        <span className="hidden text-brand group-open:inline">-</span>
        {s.label}
        <Tick on={Boolean(s.check)} />
      </summary>
      <div className="mt-1 border-l-2 border-brand pl-4">{s.body}</div>
    </details>
  );
}
