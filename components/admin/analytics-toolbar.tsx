"use client";

import * as React from "react";
import Link from "@/components/site/link";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";

import { useVisitFilter } from "@/components/admin/analytics-loads";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { setOff } from "@/lib/on-the-way";
import { ANALYTICS_RANGES, NARROWED_BY, filterHref, readFilter } from "@/lib/visit-filter";
import { DEVICES, countryName } from "@/lib/visit-stats";

const PARTS = {
  visits: { path: "/admin/analytics", label: "Visits", search: "Search pages, sites, countries, questions" },
  questions: { path: "/admin/analytics/questions", label: "Questions", search: "Search questions, answers, sites" },
} as const;
export type AnalyticsPart = keyof typeof PARTS;

/**
 * Visits or questions, a search over either, how far back to look, and what
 * the page is narrowed to, all of it as last asked for, so a tap shows at
 * once. On a phone the search has a line to itself. The loading screens draw
 * this same bar, so it stands still while the numbers under it change.
 */
export function AnalyticsToolbar({ part }: { part: AnalyticsPart }) {
  const { filter, path: to } = useVisitFilter();
  const { path, search } = PARTS[part];
  const chips = NARROWED_BY.filter((name) => filter[name]);

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-nowrap sm:gap-4">
        <Tabs value={to === PARTS.questions.path ? "questions" : "visits"}>
          <TabsList aria-label="What to look at">
            {Object.entries(PARTS).map(([name, { path: to, label }]) => (
              <TabsTrigger key={name} value={name} className="px-3 text-xs" asChild>
                <Link href={filterHref(to, filter, { show: "all" })}>{label}</Link>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Tabs value={String(filter.days)} className="sm:order-last">
          <TabsList aria-label="Date range">
            {ANALYTICS_RANGES.map((days) => (
              <TabsTrigger key={days} value={String(days)} className="px-2 font-mono text-xs sm:px-2.5" asChild>
                <Link href={filterHref(path, filter, { days })}>{days === 365 ? "1y" : `${days}d`}</Link>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <SearchBox
          q={filter.q}
          placeholder={search}
          href={(q) => filterHref(path, readFilter(new URLSearchParams(window.location.search)), { q })}
        />
      </div>
      {chips.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 font-mono text-xs">
          <span className="text-muted-foreground">only</span>
          {chips.map((name) => {
            const value = filter[name]!;
            return (
              <Link
                key={name}
                href={filterHref(path, filter, { [name]: null })}
                aria-label={`Stop narrowing to ${chipLabel(name, value)}`}
                className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border border-brand/40 px-2.5 text-brand transition-colors duration-150 hover:bg-brand/10 max-md:h-9 max-md:px-3"
              >
                <span className="truncate">{chipLabel(name, value)}</span>
                <X aria-hidden className="size-3 shrink-0" />
              </Link>
            );
          })}
          {filter.page ? (
            <Link href={filter.page} className="px-1.5 py-1 text-muted-foreground hover:text-brand">
              open this page ↗
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function chipLabel(name: (typeof NARROWED_BY)[number], value: string): string {
  switch (name) {
    case "from":
      return value === "direct" ? "came straight here" : `from ${value}`;
    case "country":
      return countryName(value);
    case "device":
      return DEVICES[value as keyof typeof DEVICES];
    case "visitor":
      return "one visitor";
    case "page":
      return value;
  }
}

/** Searches as you type, a moment after the last key. */
function SearchBox({ q, placeholder, href }: { q: string; placeholder: string; href: (q: string) => string }) {
  const router = useRouter();
  const [text, setText] = React.useState(q);
  const [pending, startTransition] = React.useTransition();
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  React.useEffect(() => () => clearTimeout(timer.current), []);

  // An address this box didn't ask for (Back, or a link without the search)
  // sets the words. One it did must not undo what was typed since.
  const [seen, setSeen] = React.useState(q);
  const [sent, setSent] = React.useState(q);
  if (q !== seen) {
    setSeen(q);
    if (q !== sent) {
      setSent(q);
      setText(q);
    }
  }

  const go = (value: string) => {
    clearTimeout(timer.current);
    setSent(value.trim());
    const to = href(value.trim());
    if (!setOff(to)) return;
    startTransition(() => router.replace(to, { scroll: false }));
  };

  return (
    <form
      role="search"
      className="w-full sm:ml-auto sm:max-w-sm"
      onSubmit={(event) => {
        event.preventDefault();
        go(text);
      }}
    >
      <InputGroup className="max-md:h-10">
        <InputGroupAddon>{pending ? <Spinner /> : <Search aria-hidden />}</InputGroupAddon>
        <InputGroupInput
          type="text"
          aria-label={placeholder}
          placeholder={placeholder}
          enterKeyHint="search"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={text}
          onChange={(event) => {
            const { value } = event.target;
            setText(value);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => go(value), 300);
          }}
        />
        {text ? (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              aria-label="Clear the search"
              onClick={() => {
                setText("");
                go("");
              }}
            >
              <X />
            </InputGroupButton>
          </InputGroupAddon>
        ) : null}
      </InputGroup>
    </form>
  );
}
