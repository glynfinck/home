import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { ShareLinks } from "@/components/admin/share-links";
import { adminListPapers, adminListPosts, adminListProjects } from "@/lib/data/admin";
import { adminGetVisits, adminListShareLinks } from "@/lib/data/visits";

export default async function LinksPage() {
  const [links, visits, posts, projects, papers] = await Promise.all([
    adminListShareLinks(),
    adminGetVisits(90),
    adminListPosts(),
    adminListProjects(),
    adminListPapers(),
  ]);
  const visitors = new Map(visits.links.map((l) => [l.key, l.visitors]));
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://glyn.dev").replace(/\/$/, "");

  const targets = [
    { path: "/", title: "Home" },
    { path: "/about", title: "About" },
    { path: "/projects", title: "Projects" },
    { path: "/research", title: "Research" },
    { path: "/blog", title: "Blog" },
    ...posts.filter((p) => p.status === "published").map((p) => ({ path: `/blog/${p.slug}`, title: `Post: ${p.title}` })),
    ...projects.filter((p) => p.status === "published").map((p) => ({ path: `/projects/${p.slug}`, title: `Project: ${p.title}` })),
    ...papers.filter((p) => p.status === "published").map((p) => ({ path: `/research/${p.slug}`, title: `Paper: ${p.title}` })),
  ];

  return (
    <div className="mx-auto max-w-4xl">
      <AdminPageHeader
        command="ln -s"
        title="Share links"
        description="A short link for each place you share the site, so you can see which one brought people in."
      />
      <div className="mt-6">
        <ShareLinks
          siteUrl={siteUrl}
          targets={targets}
          links={links.map((link) => ({ ...link, visitors: visitors.get(link.code) ?? 0 }))}
        />
      </div>
    </div>
  );
}
