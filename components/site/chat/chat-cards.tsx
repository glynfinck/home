"use client";

import * as React from "react";
import Link from "@/components/site/link";

import { Diff, Tick } from "@/components/site/experience/proof";
import {
  career,
  findPage,
  findRecord,
  newestFirst,
  proofIn,
  recordId,
  technologies,
  usesOf,
  type Catalogue,
  type SitePage,
} from "@/lib/chat/catalogue";
import { COMMANDS } from "@/lib/chat/commands";
import type { Card } from "@/lib/chat/events";
import type { LocalCard } from "@/lib/chat/transcript";
import { formatWhen, isExternal, type ExperienceRow, type ProofLink } from "@/lib/experience";
import { cn } from "@/lib/utils";

/**
 * The pieces an answer can show. The model only names one; every word and
 * link in it comes from the published records (lib/chat/catalogue.ts).
 */
type Tools = {
  /** Runs a command, as if it had been typed. */
  run: (command: string) => void;
  /** A link on the site was followed. */
  onLeave: () => void;
  /** The records couldn't be fetched, so there is nothing to draw cards from. */
  failed: boolean;
};
const ToolsContext = React.createContext<Tools>({ run: () => {}, onLeave: () => {}, failed: false });
export const CardTools = ToolsContext.Provider;

/** A box with its name set into its top edge. */
export function Boxed({
  label,
  note,
  brand,
  className,
  children,
}: {
  label: string;
  note?: string;
  brand?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const edge = "absolute -top-2.5 max-w-[calc(100%-1.25rem)] truncate bg-background px-1.5 text-xs leading-5";
  return (
    <section
      aria-label={label}
      className={cn(
        "relative mt-2.5 rounded-md border px-3.5 pt-4 pb-3",
        brand ? "border-brand" : "border-foreground/20",
        className,
      )}
    >
      <span className={cn(edge, "left-2.5", brand ? "text-brand" : "text-muted-foreground")}>{label}</span>
      {note ? <span className={cn(edge, "right-2.5 text-muted-foreground")}>{note}</span> : null}
      {children}
    </section>
  );
}

/** Rows of a name and what goes with it. */
export function Facts({ rows, wide }: { rows: [string, React.ReactNode][]; wide?: boolean }) {
  return (
    <dl className={cn("grid gap-x-3.5 gap-y-0.5", wide ? "grid-cols-[11ch_minmax(0,1fr)] max-md:gap-y-3" : "grid-cols-[7ch_minmax(0,1fr)]")}>
      {rows.map(([name, value]) => (
        <React.Fragment key={name}>
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="min-w-0 wrap-break-word text-foreground">{value}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

const LINK =
  "text-foreground underline decoration-foreground/25 underline-offset-3 hover:text-brand focus-visible:text-brand focus-visible:outline-none";

function SiteLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const { onLeave } = React.useContext(ToolsContext);
  if (/^(https?|mailto):/.test(href)) {
    return (
      <a
        href={href}
        className={cn(LINK, className)}
        {...(isExternal(href) && { target: "_blank", rel: "noreferrer" })}
      >
        {children}
        {isExternal(href) ? <span aria-hidden>{"\u00a0↗"}</span> : null}
      </a>
    );
  }
  return (
    <Link href={href} onClick={onLeave} className={cn(LINK, className)}>
      {children}
    </Link>
  );
}

const Links = ({ links }: { links: ProofLink[] }) => (
  <span className="flex flex-wrap gap-x-[2ch]">
    {links.map((l) => (
      <SiteLink key={l.href} href={l.href}>
        {l.label}
      </SiteLink>
    ))}
  </span>
);

/** Only for something that can be opened. What can't says nothing about it. */
const ProofLine = ({ links }: { links: ProofLink[] }) => (
  <span className="flex gap-[1ch]">
    <Checkable on />
    <Links links={links} />
  </span>
);

/** The tick beside what a visitor can check, and its space beside what they can't, so the names line up. */
const Checkable = ({ on }: { on: boolean }) => (
  <Tick on={on} className={cn("text-[length:inherit] leading-[inherit]", !on && "invisible")} />
);

/** Something that opens a record in the window, by typing the command for it. */
function Opens({ id, children, className }: { id: string; children: React.ReactNode; className?: string }) {
  const { run } = React.useContext(ToolsContext);
  return (
    <button
      type="button"
      onClick={() => run(`/open ${id}`)}
      className={cn("min-w-0 text-left text-foreground hover:text-brand focus-visible:text-brand focus-visible:outline-none", className)}
    >
      {children}
    </button>
  );
}

const years = (r: ExperienceRow) =>
  r.ended ? `${formatWhen(r.date)} to ${formatWhen(r.ended)}` : `${r.career ? "from " : ""}${formatWhen(r.date)}`;

function RecordCard({ row, all, whole }: { row: ExperienceRow; all: ExperienceRow[]; whole?: boolean }) {
  const parent = all.find((r) => r.id === row.parent);
  const place = row.organisation ?? (parent && (parent.organisation ?? parent.title));
  const facts: [string, React.ReactNode][] = [["when", years(row)]];
  if (place) facts.push([parent ? "at" : "with", place]);
  if (row.teamSize) facts.push(["team", row.teamSize === 1 ? "just me" : `${row.teamSize} people`]);
  if (row.stack.length > 0) facts.push(["stack", row.stack.join(", ")]);
  if (row.highlights.length > 0) facts.push(["numbers", row.highlights.map((h) => `${h.value} ${h.label}`).join(", ")]);
  if (row.links.length > 0) facts.push(["proof", <ProofLine key="proof" links={row.links} />]);
  facts.push([
    "more",
    <Links key="more" links={[...row.pages, { label: "on the graph", href: `/experience#${row.slug}` }]} />,
  ]);
  return (
    <Boxed label={recordId(row)}>
      <div className="space-y-2">
        <p>
          <strong className="font-medium text-foreground">{row.title}</strong>
          <br />
          {row.summary}
        </p>
        {whole
          ? row.parts.map((part) => (
              <div key={part.key}>
                <p className="text-muted-foreground">{part.label}</p>
                {part.changes.length > 0 ? <Diff changes={part.changes} className="my-1 text-[length:inherit]" /> : null}
                {part.text ? <p className="whitespace-pre-line">{part.text}</p> : null}
              </div>
            ))
          : null}
        <Facts rows={facts} />
      </div>
    </Boxed>
  );
}

/** An address as text. A long one goes on to the next line after a slash (the invisible \u200b), arrow and all. */
const address = (href: string) => href.replace(/^https:\/\//, "").replaceAll("/", "/\u200b");

function PageCard({ page }: { page: SitePage }) {
  const facts: [string, React.ReactNode][] = [];
  if (page.stack.length > 0) facts.push(["stack", page.stack.join(", ")]);
  if (page.links.length > 0) facts.push(["proof", <ProofLine key="proof" links={page.links} />]);
  facts.push(["open", <Links key="open" links={[{ label: address(page.href), href: page.href }]} />]);
  return (
    <Boxed label={page.id}>
      <div className="space-y-2">
        <p>
          <strong className="font-medium text-foreground">{page.title}</strong>
          {page.line ? <span className="line-clamp-4">{page.line}</span> : null}
        </p>
        <Facts rows={facts} />
      </div>
    </Boxed>
  );
}

function Entry({ id, catalogue, whole }: { id: string; catalogue: Catalogue; whole?: boolean }) {
  const row = findRecord(catalogue, id);
  if (row) return <RecordCard row={row} all={catalogue.records} whole={whole} />;
  const page = findPage(catalogue, id);
  return page ? <PageCard page={page} /> : null;
}

function Change({ id, catalogue }: { id: string; catalogue: Catalogue }) {
  const row = findRecord(catalogue, id);
  const changes = row?.parts.flatMap((p) => p.changes) ?? [];
  if (!row) return null;
  if (changes.length === 0) return <Entry id={id} catalogue={catalogue} />;
  return (
    <Boxed label={id} note="what changed">
      <Opens id={id} className="mb-2 block font-medium">
        {row.title}
      </Opens>
      <Diff changes={changes} className="max-w-none text-[length:inherit]" />
    </Boxed>
  );
}

/** Lines of a file, as they are in the repository. */
function CodeCard({ of: { id, path, from, lines, href } }: { of: Extract<Card, { card: "code" }> }) {
  const last = from + lines.length - 1;
  return (
    <Boxed label={path}>
      <pre tabIndex={0} aria-label={`Lines ${from} to ${last}`} className="-mx-3.5 mb-2.5 overflow-x-auto px-3.5 text-xs leading-5 outline-none focus-visible:bg-muted">
        <code className="block w-max min-w-full font-mono text-foreground">
          {lines.map((line, i) => (
            <span key={i} className="block">
              <span aria-hidden className="mr-[2ch] inline-block text-right text-muted-foreground select-none" style={{ width: `${String(last).length}ch` }}>
                {from + i}
              </span>
              {line || " "}
            </span>
          ))}
        </code>
      </pre>
      <Facts
        rows={[
          ["lines", lines.length === 1 ? from : `${from} to ${last}`],
          ["in", <SiteLink key="in" href={href}>{id.replace("github/", "")}</SiteLink>],
        ]}
      />
    </Boxed>
  );
}

const ROW = "flex min-h-7 items-start justify-between gap-x-4 py-0.5 max-md:min-h-10 max-md:py-2";

function ProofCard({ ids, catalogue }: { ids: string[]; catalogue: Catalogue }) {
  const items = proofIn(catalogue, ids);
  if (items.length === 0) return null;
  return (
    <Boxed label="proof" note="open any of these">
      <ul>
        {items.map((item) => (
          <li key={item.id} className={ROW}>
            <span className="flex min-w-0 gap-[1ch]">
              <Checkable on />
              <Opens id={item.id}>{item.title}</Opens>
            </span>
            <span className="shrink-0">
              <Links links={item.links.slice(0, 3)} />
            </span>
          </li>
        ))}
      </ul>
    </Boxed>
  );
}

function StackCard({ name, catalogue }: { name: string; catalogue: Catalogue }) {
  const uses = usesOf(catalogue, name);
  if (uses.length === 0) return null;
  return (
    <Boxed label={`stack/${name}`} note={`used in ${uses.length}`}>
      <ul>
        {uses.map((use) => (
          <li key={use.id} className={ROW}>
            <span className="flex min-w-0 gap-[1ch]">
              <Checkable on={use.links.length > 0} />
              <Opens id={use.id}>{use.title}</Opens>
            </span>
            <span className="shrink-0 text-muted-foreground">{use.date ? formatWhen(use.date) : null}</span>
          </li>
        ))}
      </ul>
    </Boxed>
  );
}

function StacksCard({ catalogue }: { catalogue: Catalogue }) {
  const { run } = React.useContext(ToolsContext);
  return (
    <Boxed label="stack" note="pick one">
      <ul className="flex flex-wrap gap-x-[2ch] gap-y-1 max-md:gap-y-3">
        {technologies(catalogue).map(({ name, count }) => (
          <li key={name}>
            <button
              type="button"
              onClick={() => run(`/stack ${name}`)}
              className="text-foreground hover:text-brand focus-visible:text-brand focus-visible:outline-none"
            >
              {name} <span className="text-muted-foreground">{count}</span>
            </button>
          </li>
        ))}
      </ul>
    </Boxed>
  );
}

function RecordsCard({ catalogue }: { catalogue: Catalogue }) {
  return (
    <Boxed label="experience" note={`${catalogue.records.length} records`}>
      <ul>
        {newestFirst(catalogue.records).map((row) => (
          <li key={row.id} className={ROW}>
            <span className="flex min-w-0 gap-[1ch]">
              <Checkable on={row.links.length > 0} />
              <Opens id={recordId(row)}>{row.title}</Opens>
            </span>
            <span className="shrink-0 text-muted-foreground">{formatWhen(row.date)}</span>
          </li>
        ))}
      </ul>
    </Boxed>
  );
}

function TimelineCard({ catalogue }: { catalogue: Catalogue }) {
  const rows = career(catalogue);
  if (rows.length === 0) return null;
  return (
    <Boxed label="git log --first-parent">
      <ol>
        {rows.map((row, i) => (
          <li key={row.id} className="relative grid grid-cols-[7px_8ch_minmax(0,1fr)] gap-x-[1.5ch] py-0.5 max-md:py-2">
            {i < rows.length - 1 ? (
              <span aria-hidden className="absolute top-3 -bottom-2 left-[3px] w-px bg-foreground/20 max-md:top-4" />
            ) : null}
            <span aria-hidden className="mt-[7px] size-[7px] rounded-full bg-brand" />
            <span className="text-muted-foreground">{formatWhen(row.date)}</span>
            <Opens id={recordId(row)}>
              {row.title}
              {row.organisation ? <span className="text-muted-foreground">, {row.organisation}</span> : null}
            </Opens>
          </li>
        ))}
      </ol>
    </Boxed>
  );
}

function ContactCard({ catalogue }: { catalogue: Catalogue }) {
  if (catalogue.contact.length === 0) return null;
  return (
    <Boxed label="contact">
      <Facts
        wide
        rows={catalogue.contact.map(({ label, href }) => [
          label,
          <SiteLink key={href} href={href}>
            {href.startsWith("mailto:") ? href.slice(7) : href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
          </SiteLink>,
        ])}
      />
    </Boxed>
  );
}

function HelpCard() {
  const { run } = React.useContext(ToolsContext);
  return (
    <Boxed label="help">
      <Facts
        wide
        rows={[
          ...COMMANDS.map(({ name, about }): [string, React.ReactNode] => [
            name,
            <button
              key={name}
              type="button"
              onClick={() => run(name)}
              className="w-full text-left hover:text-brand focus-visible:text-brand focus-visible:outline-none"
            >
              {about}
            </button>,
          ]),
          ["@", "point at a page or record"],
          ["esc", "stop, then close"],
        ]}
      />
    </Boxed>
  );
}

export function ChatCard({ of, catalogue }: { of: Card | LocalCard; catalogue: Catalogue | null }) {
  const { failed } = React.useContext(ToolsContext);
  if (of.card === "help") return <HelpCard />;
  if (of.card === "code") return <CodeCard of={of} />;
  if (!catalogue) {
    return (
      <p className="text-muted-foreground">{failed ? "The records didn't load." : "Opening the records…"}</p>
    );
  }
  switch (of.card) {
    case "entry":
      return <Entry id={of.id} catalogue={catalogue} />;
    case "open":
      return <Entry id={of.id} catalogue={catalogue} whole />;
    case "change":
      return <Change id={of.id} catalogue={catalogue} />;
    case "proof":
      return <ProofCard ids={of.ids} catalogue={catalogue} />;
    case "stack":
      return <StackCard name={of.name} catalogue={catalogue} />;
    case "stacks":
      return <StacksCard catalogue={catalogue} />;
    case "records":
      return <RecordsCard catalogue={catalogue} />;
    case "timeline":
      return <TimelineCard catalogue={catalogue} />;
    case "contact":
      return <ContactCard catalogue={catalogue} />;
  }
}
