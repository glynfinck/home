export type Rec = {
  id: string; title: string; line: string; when: string; lane: 0 | 1 | 2; org?: string; stack?: string[];
  links?: string[]; page?: string; strong?: boolean; diff?: { before: string; after: string }[]; body?: string;
  /** A record with no page of its own tells its whole story in the row. */
  story?: { k: string; v: string }[]; kids?: string[];
};
// Newest first. Everything here is already public on glyn.dev.
export const RECORDS: Rec[] = [
  { id: "jonz", title: "Jonz", line: "A chore app that deals a shared house's work out fairly.", when: "Nov 2026", lane: 2, stack: ["Expo", "Next.js", "Supabase", "Claude"], links: ["live", "code"], page: "project page", body: "283 merged pull requests in three weeks." },
  { id: "pub-golf", title: "Pub Golf", line: "Live scoring for a pub crawl. Join with a code, no account.", when: "Aug 2026", lane: 2, stack: ["Next.js", "Supabase", "PWA"], links: ["live", "code"], page: "project page" },
  { id: "pairs", title: "Pairs trading in crypto markets", line: "A paper on a trade that looks good and can't be traded.", when: "Jul 2026", lane: 2, links: ["pdf"], page: "why it doesn't trade" },
  { id: "graph-editor", title: "Graph Editor", line: "A 2021 side project, rebuilt with AI in a few days.", when: "Jul 2026", lane: 2, stack: ["Next.js", "Python", "Pixi.js"], links: ["live", "code"], page: "project page" },
  { id: "issue", title: "AI tools that investigate production issues", line: "From days to minutes at CC&L.", when: "2026", lane: 1, stack: ["kdb+"], page: "mentioned in Mirroring the SDLC", diff: [{ before: "days to investigate a production issue", after: "minutes" }],
    story: [
      { k: "problem", v: "Tracing a production issue meant searching the code, the data systems and old tickets by hand. It could take days." },
      { k: "what I did", v: "Built tools that let an AI search all three and connect what it finds. They only read, so they can say what is wrong but never change anything." },
      { k: "what changed", v: "" },
      { k: "my part", v: "Built it, on the data management team." },
    ] },
  { id: "kdb-tools", title: "Tools that let AI agents ship kdb+ jobs", line: "One tool for every stage, from the ticket to the pull request.", when: "2026", lane: 1, stack: ["kdb+", "Jira", "Azure DevOps"], page: "Mirroring the SDLC" },
  { id: "senior", title: "Senior Systems Developer", org: "CC&L", line: "Builds the firm's Python orchestration platform.", when: "Jan 2026", lane: 0, strong: true, stack: ["Python", "kdb+"],
    story: [
      { k: "the job", v: "Data and workflow platforms for investment management, on the data management team in London." },
      { k: "day to day", v: "Most of my time goes into the Python orchestration platform that our investment systems teams run on." },
    ], kids: ["issue", "kdb-tools"] },
  { id: "london", title: "Moved to the London office", org: "CC&L", line: "From Vancouver, by way of three months travelling.", when: "Nov 2023", lane: 0 },
  { id: "joined", title: "Joined Connor, Clark & Lunn", org: "Vancouver", line: "kdb+ systems for financial data.", when: "2022", lane: 0, strong: true, stack: ["kdb+"] },
  { id: "ubc", title: "Engineering Physics", org: "UBC", line: "Started in 2016, after a year at UVic.", when: "2021", lane: 0, strong: true },
  { id: "trashbot", title: "Trashbot", line: "A robot that maps a room and picks up plastic bottles.", when: "2020", lane: 1, stack: ["ROS", "Python", "YOLO"], links: ["code"], page: "project page" },
  { id: "precision-os", title: "Precision OS", line: "Lining up a fractured bone in VR, for surgeons.", when: "2019", lane: 1, stack: ["C++", "ITK", "Unreal Engine 4"], page: "project page" },
  { id: "calvin", title: "CALVIN", line: "A competition robot, built by three of us.", when: "2017", lane: 1, stack: ["Arduino", "C"], links: ["code", "site"], page: "project page" },
];
