/** The shell command About stands for. */
export const ABOUT_COMMAND = "whoami";

/**
 * How each public index page opens: its shell command, title and description.
 *
 * A page and the loading state in front of it read them from here, so what
 * shows while a page loads is always what that page says: `ls research/` for
 * the research index. The address bar in the wordmark spells the same path, so
 * the two never disagree either. The admin's are in
 * components/admin/admin-pages.tsx.
 */
export const SITE_PAGES = {
  blog: {
    command: "ls blog/",
    title: "Writing",
    description: "Software engineering, research, and the experiments in between.",
  },
  experience: {
    command: "git log --graph",
    title: "Experience",
    description: "What I've worked on, and how much of it you can check for yourself.",
  },
  projects: {
    command: "ls projects/",
    title: "Selected work",
    description: "Systems, tools, and experiments — mostly around markets and data infrastructure.",
  },
  research: {
    command: "ls research/",
    title: "Research",
    description: "Write-ups and empirical studies. Every paper is a free PDF, no sign-up required.",
  },
} as const;
