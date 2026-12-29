import { Maximize2, X } from "lucide-react";

import { Diff, Proof, Tick } from "./bits";
import { RECORDS, whenOf } from "./records";

export function AskButton() {
  return (
    <button
      type="button"
      data-ask
      aria-label="Ask glyn.dev"
      className="fixed right-5 bottom-7 z-40 inline-flex h-14 items-center bg-brand font-mono text-sm font-medium text-zinc-950 md:right-6 md:bottom-6 md:h-12"
    >
      <b className="w-14 text-center text-lg md:w-12 md:text-sm">&gt;</b>
      <span className="hidden w-[calc(12ch+16px)] text-left md:block">ask glyn.dev</span>
    </button>
  );
}

const GROUPS = [
  { name: "own time", ids: ["jonz", "pub-golf", "pairs", "graph-editor"] },
  { name: "at CC&L", ids: ["issue", "kdb-tools", "senior"] },
  { name: "at UBC", ids: ["trashbot", "precision-os", "calvin"] },
];

export function ChatPanel() {
  return (
    <section
      data-panel
      role="dialog"
      aria-label="Ask glyn.dev"
      className="fixed inset-0 z-[60] flex flex-col bg-background font-mono text-[13px] leading-relaxed md:inset-auto md:right-6 md:bottom-6 md:h-[min(760px,calc(100vh-80px))] md:w-[548px] md:rounded-[10px] md:border md:border-foreground/20 md:shadow-2xl"
    >
      <header className="flex min-h-11 items-center justify-between border-b border-border pr-1 pl-4 text-xs text-muted-foreground">
        <span><span className="text-brand">$</span> ask glyn.dev</span>
        <span className="flex">
          <span className="hidden size-11 items-center justify-center md:flex"><Maximize2 className="size-3.5" /></span>
          <span className="flex size-11 items-center justify-center text-foreground"><X className="size-4" /></span>
        </span>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-4">
        <p className="border-l-2 border-brand bg-muted/50 px-3 py-1.5"><span className="text-brand">&gt;</span> /experience</p>
        <p className="mt-3 text-muted-foreground">10 records. Tap one to open it.</p>
        {GROUPS.map((g) => (
          <div key={g.name} className="mt-3">
            <p className="text-muted-foreground">{g.name}</p>
            {g.ids.map((id) => {
              const r = RECORDS.find((x) => x.id === id)!;
              return (
                <details key={id} open={id === "issue"} className="group">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 outline-none hover:text-brand md:min-h-7 [&::-webkit-details-marker]:hidden">
                    <span className="w-3 text-brand group-open:hidden">+</span>
                    <span className="hidden w-3 text-brand group-open:inline">-</span>
                    <span className="min-w-0 flex-1 truncate">{r.title}</span>
                    <span className="text-muted-foreground">{whenOf(r.date)}</span>
                    <Tick on={Boolean(r.links)} />
                  </summary>
                  <div className="mb-3 ml-5 text-muted-foreground">
                    <p>{r.line}</p>
                    {r.diff ? <Diff rows={r.diff} /> : null}
                    <Proof links={r.links} page={r.page} />
                  </div>
                </details>
              );
            })}
          </div>
        ))}
      </div>
      <div className="px-4 pb-1.5">
        <p className="flex h-12 items-center gap-2 border-l-2 border-brand bg-muted/50 pl-3 text-base text-muted-foreground"><span className="text-brand">&gt;</span> ask, or / for commands</p>
        <p className="flex min-h-9 items-center justify-between text-xs text-muted-foreground"><span>/ commands&nbsp;&nbsp;@ pages</span><span>~/about</span></p>
      </div>
    </section>
  );
}
