import { BranchesSkeleton } from "@/components/site/experience/branches";
import {
  AboutSkeleton,
  ArticleSkeleton,
  PostListSkeleton,
  ProjectGridSkeleton,
  ProjectSkeleton,
  ResearchGridSkeleton,
} from "@/components/site/loading-shell";
import { HomeSkeleton } from "@/components/site/home-skeleton";
import { PageHeader } from "@/components/site/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { SITE_PAGES } from "@/lib/commands";

const LISTS = {
  blog: <PostListSkeleton />,
  projects: <ProjectGridSkeleton />,
  research: <ResearchGridSkeleton />,
  experience: <BranchesSkeleton />,
};

/** The whole of a public page before it is there, by its address. Null for one that has none. */
export function siteScreen(path: string): React.ReactNode {
  const [section, slug, tag] = path.split("/").slice(1);
  if (!section) return <HomeSkeleton />;
  if (section === "about") return <AboutSkeleton />;
  if (!(section in LISTS)) return null;
  const name = section as keyof typeof LISTS;
  if (slug && !tag) return name === "projects" ? <ProjectSkeleton /> : <ArticleSkeleton />;
  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-16">
      {tag ? (
        <>
          <h1 className="text-3xl font-semibold tracking-tight">
            <span className="text-brand">#</span>
            {decodeURIComponent(tag)}
          </h1>
          <div className="mt-3 flex h-6 items-center">
            <Skeleton className="h-4 w-16" />
          </div>
        </>
      ) : (
        <PageHeader {...SITE_PAGES[name]} />
      )}
      {LISTS[name]}
    </section>
  );
}
