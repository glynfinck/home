import Link from "next/link";
import { Plus, Star } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { AdminList, AdminListRow } from "@/components/admin/admin-list";
import { ProjectCover } from "@/components/site/project-cover";
import { adminListProjects } from "@/lib/data/admin";

export default async function AdminProjectsPage() {
  const projects = await adminListProjects();
  const featured = projects.filter((project) => project.featured).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminPageHeader
        command="ls projects --sort order"
        title="Projects"
        description="Listed by sort order. Featured projects show on the home page."
        actions={
          <Button asChild size="sm">
            <Link href="/admin/projects/new">
              <Plus className="size-4" /> New project
            </Link>
          </Button>
        }
      />
      <AdminList
        summary={`${projects.length} projects · ${featured} featured`}
        empty="No projects yet."
      >
        {projects.map((project) => (
          <AdminListRow
            key={project.id}
            href={`/admin/projects/${project.id}`}
            status={project.status}
            lead={
              <ProjectCover
                project={project}
                sizes="80px"
                className="relative block h-10 w-16 overflow-hidden rounded-md border border-border/70 sm:h-11 sm:w-20"
              />
            }
            title={project.title}
            meta={[
              project.year ? String(project.year) : null,
              (project.tech_stack ?? []).slice(0, 3).join(" · "),
            ]}
            aside={
              <>
                {project.featured ? (
                  <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                    <Star className="size-3 fill-current" /> featured
                  </span>
                ) : null}
                <span>#{project.sort_order}</span>
              </>
            }
          />
        ))}
      </AdminList>
    </div>
  );
}
