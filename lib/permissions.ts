// Who can do what on glyn.dev, written out cell by cell. This is the one list:
// every page, server action, route and connector tool asks `can()`, and `can()`
// reads it from here. The table in README.md is the same list, and a test
// keeps the two the same. Modelled on Jonz's permission matrix.
//
// The database doesn't hold a copy, because it grants a browser nothing at all
// (supabase/migrations/20261201000000_api_only.sql): the app is the only way
// in, and this is what the app checks.

/** Who is asking. */
export const ROLES = {
  visitor: "Anyone, not signed in",
  reader: "Someone signed in, to comment",
  chat: "The AI visitors can ask questions, whoever is asking it",
  connector: "Claude, or another app, that Glyn has let in through /mcp",
  admin: "Glyn, signed in on glyn.dev",
} as const;
export type Role = keyof typeof ROLES;
export const ROLE_NAMES = Object.keys(ROLES) as Role[];

type Row = { about: string } & Record<Role, boolean>;

/**
 * Permissions are named as in Jonz, a resource and a level: `read`,
 * `write_own` (only your own rows) or `write` (anyone's). A new one doesn't
 * compile until every role has an answer.
 *
 * `admin:read` is the whole admin, drafts included, so nothing that answers a
 * visitor may hold it.
 */
export const PERMISSIONS = {
  "site:read": {
    about: "Read what is published: posts, projects, papers, experience, charts, the About page",
    visitor: true, reader: true, chat: true, connector: true, admin: true,
  },
  "comments:read": {
    about: "Read the comments under a post",
    visitor: true, reader: true, chat: false, connector: true, admin: true,
  },
  "comments:write_own": {
    about: "Post a comment, and edit or delete your own",
    visitor: false, reader: true, chat: false, connector: false, admin: true,
  },
  "admin:read": {
    about: "See the admin: drafts, hidden comments, media, settings and visitor numbers",
    visitor: false, reader: false, chat: false, connector: true, admin: true,
  },
  "posts:write": {
    about: "Write, publish and delete posts",
    visitor: false, reader: false, chat: false, connector: true, admin: true,
  },
  "projects:write": {
    about: "Write, publish and delete projects",
    visitor: false, reader: false, chat: false, connector: true, admin: true,
  },
  "papers:write": {
    about: "Write, publish and delete papers, and upload their PDFs",
    visitor: false, reader: false, chat: false, connector: true, admin: true,
  },
  "experience:write": {
    about: "Write, publish and delete experience records and their kinds",
    visitor: false, reader: false, chat: false, connector: true, admin: true,
  },
  "charts:write": {
    about: "Change and delete charts and the datasets behind them",
    visitor: false, reader: false, chat: false, connector: true, admin: true,
  },
  "tags:write": {
    about: "Change, merge and delete technology logos",
    visitor: false, reader: false, chat: false, connector: true, admin: true,
  },
  "media:write": {
    about: "Upload and delete images and files",
    visitor: false, reader: false, chat: false, connector: true, admin: true,
  },
  "comments:write": {
    about: "Hide, show and delete anyone's comment",
    visitor: false, reader: false, chat: false, connector: true, admin: true,
  },
  "share_links:write": {
    about: "Make and delete share links",
    visitor: false, reader: false, chat: false, connector: true, admin: true,
  },
  "settings:write": {
    about: "Change the profile, links, About page and search details, and refresh the site",
    visitor: false, reader: false, chat: false, connector: true, admin: true,
  },
  "approvals:write": {
    about: "Let an app in, and approve the deletes it asks for",
    visitor: false, reader: false, chat: false, connector: false, admin: true,
  },
} as const satisfies Record<string, Row>;
export type Permission = keyof typeof PERMISSIONS;
export const PERMISSION_NAMES = Object.keys(PERMISSIONS) as Permission[];

/** Whether `role` may do it. Null is someone we couldn't place, who may do nothing. */
export function can(role: Role | null | undefined, permission: Permission): boolean {
  return role != null && PERMISSIONS[permission][role];
}

/** The matrix as README.md shows it. */
export function matrixTable(): string {
  const row = (cells: string[]) => `| ${cells.join(" | ")} |`;
  return [
    row(["Permission", ...ROLE_NAMES, "What it lets someone do"]),
    row(["---", ...ROLE_NAMES.map(() => ":-:"), "---"]),
    ...PERMISSION_NAMES.map((name) =>
      row([`\`${name}\``, ...ROLE_NAMES.map((role) => (can(role, name) ? "✓" : "")), PERMISSIONS[name].about]),
    ),
  ].join("\n");
}
