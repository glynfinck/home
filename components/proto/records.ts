import { KINDS, type KindId } from "./kinds";

export type Rec = {
  id: string; title: string; line: string; org?: string; stack?: string[];
  /** Position on the page comes from these three, see graph.ts. */
  kind: KindId; date: string; parent?: string;
  links?: string[]; page?: string; diff?: { before: string; after: string }[]; body?: string;
  /** A record with no page of its own tells its whole story in the row. */
  story?: { k: string; v: string }[];
};
// Newest first. Everything here is already public on glyn.dev.
export const RECORDS: Rec[] = [
  { id: "jonz", title: "Jonz", line: "A chore app that deals a shared house's work out fairly.", kind: "project", date: "2026-11", stack: ["Expo", "Next.js", "Supabase", "Claude"], links: ["live", "code"], page: "project page", body: "283 merged pull requests in three weeks." },
  { id: "pub-golf", title: "Pub Golf", line: "Live scoring for a pub crawl. Join with a code, no account.", kind: "project", date: "2026-08", stack: ["Next.js", "Supabase", "PWA"], links: ["live", "code"], page: "project page" },
  { id: "pairs", title: "Pairs trading in crypto markets", line: "A paper on a trade that looks good and can't be traded.", kind: "research", date: "2026-07", links: ["pdf"], page: "why it doesn't trade" },
  { id: "graph-editor", title: "Graph Editor", line: "A 2021 side project, rebuilt with AI in a few days.", kind: "project", date: "2026-07", stack: ["Next.js", "Python", "Pixi.js"], links: ["live", "code"], page: "project page" },
  { id: "issue", title: "AI tools that investigate production issues", line: "From days to minutes at CC&L.", kind: "improvement", date: "2026", parent: "senior", stack: ["kdb+"], page: "mentioned in Mirroring the SDLC", diff: [{ before: "days to investigate a production issue", after: "minutes" }],
    story: [
      { k: "problem", v: "Tracing a production issue meant searching the code, the data systems and old tickets by hand. It could take days." },
      { k: "what I did", v: "Built tools that let an AI search all three and connect what it finds. They only read, so they can say what is wrong but never change anything." },
      { k: "what changed", v: "" },
      { k: "my part", v: "Built it, on the data management team." },
    ] },
  { id: "kdb-tools", title: "Tools that let AI agents ship kdb+ jobs", line: "One tool for every stage, from the ticket to the pull request.", kind: "improvement", date: "2026-07", parent: "senior", stack: ["kdb+", "Jira", "Azure DevOps"], page: "Mirroring the SDLC" },
  { id: "senior", title: "Senior Systems Developer", org: "CC&L", line: "Builds the firm's Python orchestration platform.", kind: "role", date: "2026-01", stack: ["Python", "kdb+"],
    story: [
      { k: "the job", v: "Data and workflow platforms for investment management, on the data management team in London." },
      { k: "day to day", v: "Most of my time goes into the Python orchestration platform that our investment systems teams run on." },
    ] },
  { id: "london", title: "Moved to the London office", org: "CC&L", line: "From Vancouver, by way of three months travelling.", kind: "role", date: "2023-11" },
  { id: "joined", title: "Joined Connor, Clark & Lunn", org: "Vancouver", line: "kdb+ systems for financial data.", kind: "role", date: "2022-01", stack: ["kdb+"] },
  { id: "ubc", title: "Engineering Physics", org: "UBC", line: "Graduated in 2021. The first year was at UVic.", kind: "education", date: "2016-09" },
  { id: "trashbot", title: "Trashbot", line: "A robot that maps a room and picks up plastic bottles.", kind: "project", date: "2020", parent: "ubc", stack: ["ROS", "Python", "YOLO"], links: ["code"], page: "project page" },
  { id: "precision-os", title: "Precision OS", line: "Lining up a fractured bone in VR, for surgeons.", kind: "project", date: "2019", parent: "ubc", stack: ["C++", "ITK", "Unreal Engine 4"], page: "project page" },
  { id: "calvin", title: "CALVIN", line: "A competition robot, built by three of us.", kind: "competition", date: "2017", parent: "ubc", stack: ["Arduino", "C"], links: ["code", "site"], page: "project page" },
];

/** Made-up additions, to show the page rearranging itself. Never real records. */
export const EXAMPLES: Rec[] = [
  { id: "ex-role", title: "Example: a new job", org: "Example Ltd", line: "Added with a start date of February 2027.", kind: "role", date: "2027-02" },
  { id: "ex-improvement", title: "Example: something built there", line: "Sits under the new job.", kind: "improvement", date: "2027-05", parent: "ex-role" },
  { id: "ex-talk", title: "Example: a talk", line: "Sits under nothing, dated May 2024.", kind: "project", date: "2024-05" },
  { id: "ex-coop", title: "Example: a summer job", line: "Held during the degree, so it sits under it.", kind: "role", date: "2018-05", parent: "ubc" },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** `2026-07` as `Jul 2026`, `2026` as it is. */
export const whenOf = (date: string) =>
  date.length === 4 ? date : `${MONTHS[Number(date.slice(5)) - 1]} ${date.slice(0, 4)}`;

/** A record as the graph wants it. */
export const forGraph = (r: Rec) => ({ ...r, career: KINDS[r.kind].career });
