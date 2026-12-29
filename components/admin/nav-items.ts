import {
  Activity,
  ChartSpline,
  Link2,
  FileText,
  FolderKanban,
  GitBranch,
  Images,
  LayoutDashboard,
  MessageSquare,
  PenSquare,
  Settings,
  Sheet,
  Tags,
} from "lucide-react";

/**
 * Single source of truth for the admin sidebar links, shared by the desktop
 * `<aside>` and the mobile drawer so they never drift apart.
 */
export const ADMIN_NAV = [
  { href: "/admin", label: "Overview", file: "overview", icon: LayoutDashboard, group: 0 },
  { href: "/admin/analytics", label: "Analytics", file: "analytics", icon: Activity, group: 0 },
  { href: "/admin/links", label: "Share links", file: "links/", icon: Link2, group: 0, count: "links" },
  { href: "/admin/posts", label: "Posts", file: "posts/", icon: PenSquare, group: 1, count: "posts" },
  { href: "/admin/projects", label: "Projects", file: "projects/", icon: FolderKanban, group: 1, count: "projects" },
  { href: "/admin/research", label: "Research", file: "research/", icon: FileText, group: 1, count: "research" },
  { href: "/admin/experience", label: "Experience", file: "experience/", icon: GitBranch, group: 1, count: "experience" },
  { href: "/admin/media", label: "Media", file: "media/", icon: Images, group: 2 },
  { href: "/admin/datasets", label: "Datasets", file: "datasets/", icon: Sheet, group: 2, count: "datasets" },
  { href: "/admin/charts", label: "Charts", file: "charts/", icon: ChartSpline, group: 2, count: "charts" },
  { href: "/admin/kinds", label: "Tag icons", file: "tag-icons/", icon: Tags, group: 2, count: "kinds" },
  { href: "/admin/comments", label: "Comments", file: "comments/", icon: MessageSquare, group: 3, count: "newComments" },
  { href: "/admin/settings", label: "Settings", file: "settings", icon: Settings, group: 3 },
] as const;

export type AdminNavItem = (typeof ADMIN_NAV)[number];
