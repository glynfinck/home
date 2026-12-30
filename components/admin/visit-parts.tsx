import * as React from "react";
import Link from "@/components/site/link";

import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { pagesAround, type Paged } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { DEVICES, countryName, wordsOf } from "@/lib/visit-stats";
import { DIRECT, type Device } from "@/lib/visit-filter";

/** Text with the words that were searched for marked. */
export function Marked({ text, q }: { text: string; q: string }) {
  const words = wordsOf(q).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (words.length === 0) return text;
  // Odd pieces are what matched.
  return text
    .split(new RegExp(`(${words.join("|")})`, "gi"))
    .map((piece, i) =>
      i % 2 ? (
        <mark key={i} className="rounded-xs bg-brand/20 text-foreground">
          {piece}
        </mark>
      ) : (
        piece
      ),
    );
}

/** Where someone came from: a share link by its label, a site by its name. */
export function Source({ source, labels, q = "" }: { source: string; labels: Map<string, string>; q?: string }) {
  if (source === DIRECT) return <span>Straight here</span>;
  const label = labels.get(source);
  if (!label) return <Marked text={source} q={q} />;
  return (
    <>
      <Marked text={label} q={q} />{" "}
      <span className="font-mono text-[11px] font-normal text-muted-foreground">{source}</span>
    </>
  );
}

const PAGES_SHOWN = 6;

/** The pages someone read, in order. A long visit keeps its start and its end. */
export function Trail({ pages, q = "" }: { pages: string[]; q?: string }) {
  const cut = pages.length > PAGES_SHOWN ? pages.length - PAGES_SHOWN : 0;
  const half = PAGES_SHOWN / 2;
  const shown = cut ? [...pages.slice(0, half), null, ...pages.slice(-half)] : pages;
  return (
    <span className="font-mono text-xs leading-relaxed wrap-anywhere text-muted-foreground">
      {shown.map((page, i) => (
        <React.Fragment key={i}>
          {i > 0 ? <span className="opacity-60"> → </span> : null}
          {page === null ? (
            `${cut} more`
          ) : (
            <Link href={page} className="hover:text-brand hover:underline">
              <Marked text={page} q={q} />
            </Link>
          )}
        </React.Fragment>
      ))}
    </span>
  );
}

/** "United Kingdom, phone", as far as it is known. */
export const whereabouts = (country: string | null, device: string | null): string =>
  [country && countryName(country), device && DEVICES[device as Device]?.toLowerCase()].filter(Boolean).join(", ");

/** Where a page's list starts. Its pages link here, below the header that stays at the top. */
export const LIST = { id: "list", className: "md:scroll-mt-14" };

/** Which part of the list this is, and the way to the others. */
export function ListPages({ list, href }: { list: Paged; href: (page: number) => string }) {
  if (list.pages === 1) return null;
  const { at, pages, first, last, total } = list;
  const to = (page: number) => `${href(page)}#${LIST.id}`;
  const size = "size-9 font-mono text-xs tabular-nums max-md:h-11 max-[359px]:w-7";
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <p className="font-mono text-xs text-muted-foreground tabular-nums">
        {first.toLocaleString("en-US")}–{last.toLocaleString("en-US")} of {total.toLocaleString("en-US")}
      </p>
      <Pagination className="-mr-2">
        <PaginationContent className="gap-0.5">
          {at > 1 ? (
            <PaginationItem>
              <PaginationPrevious href={to(at - 1)} className={size} />
            </PaginationItem>
          ) : null}
          {pagesAround(at, pages).map((page, i) => (
            <PaginationItem key={page ?? `gap-${i}`}>
              {page === null ? (
                <PaginationEllipsis className="w-6 max-[359px]:w-5" />
              ) : (
                <PaginationLink href={to(page)} isActive={page === at} aria-label={`Page ${page}`} className={cn(size, page > 999 && "w-auto px-2")}>
                  {page}
                </PaginationLink>
              )}
            </PaginationItem>
          ))}
          {at < pages ? (
            <PaginationItem>
              <PaginationNext href={to(at + 1)} className={size} />
            </PaginationItem>
          ) : null}
        </PaginationContent>
      </Pagination>
    </div>
  );
}
