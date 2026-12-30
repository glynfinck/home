"use client";

import * as React from "react";
import Link from "@/components/site/link";
import { useSearchParams } from "next/navigation";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NOTICED, useOnTheWay } from "@/lib/on-the-way";
import { useSitePathname } from "@/lib/use-site-pathname";
import { changing, readFilter, type Shown, type VisitFilter } from "@/lib/visit-filter";

const ANALYTICS = "/admin/analytics";

/** The filter the page is on the way to, or has. Tabs and chips go by it, so they answer to the tap. */
export function useVisitFilter(ms = 0): { filter: VisitFilter; path: string } {
  const params = useSearchParams();
  const here = useSitePathname();
  const to = useOnTheWay(ms);
  if (!to?.startsWith(ANALYTICS)) return { filter: readFilter(params), path: here };
  const url = new URL(to, "http://here");
  return { filter: readFilter(url.searchParams), path: url.pathname };
}

/** Longer than a search as you type usually takes. A skeleton for each letter would only flash. */
const SEARCHED = 600;

/**
 * Part of an Analytics page, as a skeleton from the tap on anything that
 * changes it until the new numbers are in. What is there keeps its place
 * underneath, out of sight, so the page doesn't jump.
 */
export function WhileItChanges({
  part,
  skeleton,
  children,
}: {
  /** Everything under the toolbar, or only the list. */
  part: "body" | "list";
  skeleton: React.ReactNode;
  children: React.ReactNode;
}) {
  const has = readFilter(useSearchParams());
  const here = useSitePathname();
  const soon = useVisitFilter(NOTICED);
  const later = useVisitFilter(SEARCHED);
  const { filter, path } = soon.filter.q === has.q ? soon : later;
  const loading = path === here && changing(has, filter) === part;

  // Where the new numbers will start: the page's top, or the list's for its next page.
  const top = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!loading) return;
    if (part === "body") top.current!.closest("main")!.scrollIntoView();
    else if (top.current!.getBoundingClientRect().top < 0) top.current!.scrollIntoView();
  }, [loading, part]);

  return (
    <div ref={top} className="grid scroll-mt-14 grid-cols-[minmax(0,1fr)] *:col-start-1 *:row-start-1">
      <div aria-hidden={loading || undefined} className={loading ? "invisible" : undefined}>
        {children}
      </div>
      {loading ? <div>{skeleton}</div> : null}
    </div>
  );
}

/** Which questions to list, each with how many there are. */
export function ShownTabs({ tabs }: { tabs: { show: Shown; label: string; count: number; href: string }[] }) {
  const { show } = useVisitFilter().filter;
  return (
    <Tabs value={show}>
      <TabsList aria-label="Which questions" className="max-sm:flex max-sm:w-full">
        {tabs.map((tab) => (
          <TabsTrigger key={tab.show} value={tab.show} className="gap-1 px-1 text-xs sm:px-3" asChild>
            <Link href={tab.href} scroll={false}>
              {tab.label} <span className="font-mono tabular-nums opacity-70">{tab.count}</span>
            </Link>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
