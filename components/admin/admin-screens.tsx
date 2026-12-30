import {
  CommentsSkeleton,
  EditorSkeleton,
  ExperienceKindsSkeleton,
  KindsSkeleton,
  LinksSkeleton,
  ListPageSkeleton,
  MediaSkeleton,
  OverviewSkeleton,
  PreviewSkeleton,
  type EditorShape,
} from "@/components/admin/admin-skeletons";
import { AnalyticsSkeleton } from "@/components/admin/analytics-skeleton";
import { ADMIN_PAGES } from "@/components/admin/admin-pages";

const LISTS: Record<string, React.ReactNode> = {
  posts: <ListPageSkeleton page={ADMIN_PAGES.posts} rows={5} />,
  projects: <ListPageSkeleton action="w-28.5" page={ADMIN_PAGES.projects} rows={5} lead hint={false} />,
  research: <ListPageSkeleton action="w-26.5" page={ADMIN_PAGES.research} rows={3} />,
  experience: <ListPageSkeleton action="w-60" page={ADMIN_PAGES.experience} rows={8} lead="dot" hint={false} />,
  datasets: <ListPageSkeleton action="w-29" page={ADMIN_PAGES.datasets} rows={6} />,
  charts: <ListPageSkeleton action="w-26" page={ADMIN_PAGES.charts} rows={4} hint={false} />,
  comments: <CommentsSkeleton />,
  links: <LinksSkeleton />,
  media: <MediaSkeleton />,
  kinds: <KindsSkeleton />,
  settings: <EditorSkeleton shape="settings" />,
  analytics: <AnalyticsSkeleton part="visits" />,
};

const EDITORS: Record<string, EditorShape> = {
  posts: "post",
  projects: "project",
  research: "paper",
  experience: "experience",
  datasets: "dataset",
  charts: "chart",
};

/**
 * Every admin page before its data is there, by its address. The page's
 * `loading.tsx` shows it, and so does `PageOnTheWay` from the tap that leads
 * to it, so the two can't differ.
 */
export function adminScreen(path: string): React.ReactNode {
  const [section, id, part] = path.split("/").slice(2);
  if (!section) return <OverviewSkeleton />;
  if (!id) return LISTS[section] ?? null;
  if (section === "analytics") return <AnalyticsSkeleton part="questions" />;
  if (section === "experience" && id === "graph") return <EditorSkeleton shape="graph" />;
  if (section === "experience" && id === "kinds") return <ExperienceKindsSkeleton />;
  if (part === "preview") return <PreviewSkeleton />;
  return EDITORS[section] ? <EditorSkeleton shape={EDITORS[section]} isNew={id === "new"} /> : null;
}
