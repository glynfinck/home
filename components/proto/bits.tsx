import { cn } from "@/lib/utils";

export function Tick({ on }: { on: boolean }) {
  return (
    <span
      className={cn("font-mono text-xs whitespace-pre", on ? "text-brand" : "text-muted-foreground")}
      aria-label={on ? "You can check this" : "Own account"}
    >
      {on ? "[x]" : "[ ]"}
    </span>
  );
}

export function Diff({ rows }: { rows: { before: string; after: string }[] }) {
  return (
    <div className="my-3 max-w-xl overflow-hidden rounded-md border border-border/60 font-mono text-xs">
      {rows.map((r) => (
        <div key={r.before}>
          <p className="flex gap-3 bg-red-500/10 px-3 py-1.5 text-red-700 dark:text-red-300">
            <span>-</span>
            {r.before}
          </p>
          <p className="flex gap-3 bg-brand/10 px-3 py-1.5 text-brand">
            <span>+</span>
            {r.after}
          </p>
        </div>
      ))}
    </div>
  );
}

export function Proof({ links, page }: { links?: string[]; page?: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {links ? (
        <Tick on />
      ) : (
        <span className="flex items-center gap-2 text-muted-foreground">
          <Tick on={false} /> own account
        </span>
      )}
      {[...(links ?? []).map((l) => `${l} ↗`), ...(page ? [page] : [])].map((l) => (
        <a key={l} href="#" className="underline decoration-border underline-offset-4 hover:text-brand">
          {l}
        </a>
      ))}
    </p>
  );
}
