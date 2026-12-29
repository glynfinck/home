/**
 * The shell command each public page stands for.
 *
 * A page and the loading state in front of it read the command from here, so
 * the line typed while a page loads is always the one that page answers to:
 * `ls research/` for the research index, `whoami` for About. The address bar
 * in the wordmark spells the same path, so the two never disagree either.
 * The admin's commands live with its page titles in
 * components/admin/admin-pages.tsx.
 */
export const SITE_COMMANDS = {
  about: "whoami",
  blog: "ls blog/",
  experience: "git log --graph",
  projects: "ls projects/",
  research: "ls research/",
} as const;
