import * as React from "react";
import Link from "next/link";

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

/** Older and newer, under a list that is longer than a page. */
export function ListPages({ at, more, href }: { at: number; more: boolean; href: (page: number) => string }) {
  if (at === 1 && !more) return null;
  const link = "py-2 text-brand hover:underline";
  return (
    <nav aria-label="More of the list" className="mt-4 flex justify-between font-mono text-xs">
      {at > 1 ? (
        <Link href={href(at - 1)} className={link}>
          ← newer
        </Link>
      ) : (
        <span />
      )}
      {more ? (
        <Link href={href(at + 1)} className={link}>
          older →
        </Link>
      ) : null}
    </nav>
  );
}
