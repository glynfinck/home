/**
 * Each admin page's header: the shell command it stands for, its title and
 * its one-line description.
 *
 * The page and the loading state in front of it both read from here, so the
 * `#` line typed the moment you click a section is the same one the page then
 * shows, and the title does not change under you when the data lands.
 */
export type AdminPageInfo = {
  command: string;
  title: string;
  description?: React.ReactNode;
};

export const ADMIN_PAGES = {
  overview: {
    command: "status --today",
    title: "Overview",
    description: "Traffic and downloads for glyn.dev",
  },
  posts: { command: "ls posts --sort updated", title: "Posts" },
  projects: {
    command: "ls projects --sort order",
    title: "Projects",
    description: "Listed by sort order. Featured projects show on the home page.",
  },
  research: { command: "ls research", title: "Research" },
  experience: {
    command: "git log --graph",
    title: "Experience",
    description:
      "In the order the site shows it, worked out from each record's kind, its date and the job it sits under.",
  },
  experienceKinds: {
    command: "ls experience/kinds",
    title: "Kinds",
    description: "What a record can be, and the parts its story has.",
  },
  media: { command: "ls media", title: "Media" },
  datasets: {
    command: "ls datasets",
    title: "Datasets",
    description:
      "The tables figures are drawn from. Import a CSV or JSON file and every chart bound to the dataset picks it up.",
  },
  charts: {
    command: "ls charts",
    title: "Charts",
    description: (
      <>
        Figure specs. Drop one into an article with{" "}
        <code className="font-mono text-xs">&lt;Chart slug=&quot;…&quot; /&gt;</code>.
      </>
    ),
  },
  kinds: {
    command: "ls tag-icons",
    title: "Tag icons",
    description:
      "The logo beside each technology on the site. One row per technology; other spellings go in as aliases.",
  },
  comments: {
    command: "ls comments --threads",
    title: "Comments",
    description:
      "Comments go live straight away. Hide or delete anything that doesn't belong.",
  },
  links: {
    command: "ln -s",
    title: "Share links",
    description:
      "A short link for each place you share the site, so you can see which one brought people in.",
  },
  settings: {
    command: "vim ~/.profile",
    title: "Settings",
    description: "Everything here goes live without a redeploy.",
  },
} satisfies Record<string, AdminPageInfo>;

/** Analytics' date ranges; its command names the one being shown. */
export const ANALYTICS_RANGES = [7, 30, 90] as const;
export const DEFAULT_ANALYTICS_DAYS = 30;

export function analyticsDays(requested: string | null | undefined): number {
  const days = Number(requested);
  return ANALYTICS_RANGES.includes(days as (typeof ANALYTICS_RANGES)[number])
    ? days
    : DEFAULT_ANALYTICS_DAYS;
}

export function analyticsPage(days: number): AdminPageInfo {
  return {
    command: `tail -f visits --days ${days}`,
    title: "Analytics",
    description: "Cookieless. Bots and your own browser are left out.",
  };
}
