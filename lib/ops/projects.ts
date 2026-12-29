import "server-only";

import { z } from "zod";

import { fetchRepo } from "@/lib/github-repo";
import { adminGetProject, adminListProjects } from "@/lib/data/admin";
import { CACHE_TAGS } from "@/lib/data/settings";
import { slugify } from "@/lib/format";
import {
  OpError,
  byIdOrSlug,
  dbError,
  defineOp,
  defined,
  idSchema,
  parseOr,
  saveInput,
  slugSchema,
  statusSchema,
} from "@/lib/ops/define";

export const projectSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  slug: slugSchema,
  summary: z.string().trim().min(1, "Summary is required").describe("One line for the project card"),
  description: z.string().trim().describe("A short paragraph under the title"),
  content: z.string().describe("The project page body in MDX"),
  tech_stack: z.array(z.string().trim().min(1)).max(20).describe("Technologies (shown with logos)"),
  topics: z.array(z.string().trim().min(1)).max(12),
  // The card image on lists, and the image at the top of the project's page.
  cover_image_url: z.string().trim().describe("Card image on lists: a public URL from upload_media, or empty"),
  page_image_url: z.string().trim().describe("Image at the top of the project page, or empty"),
  github_url: z.string().trim(),
  live_url: z.string().trim(),
  featured: z.boolean(),
  sort_order: z.number().int().describe("Lower comes first"),
  // Shown on the project card. Null hides it.
  year: z.number().int().min(1990).max(2100).nullable(),
  status: statusSchema,
});

export type ProjectFields = z.infer<typeof projectSchema>;

const NEW_PROJECT: Omit<ProjectFields, "title" | "slug" | "summary"> = {
  description: "",
  content: "",
  tech_stack: [],
  topics: [],
  cover_image_url: "",
  page_image_url: "",
  github_url: "",
  live_url: "",
  featured: false,
  sort_order: 0,
  year: null,
  status: "draft",
};

export const listProjects = defineOp({
  name: "list_projects",
  about: "List every project, drafts too, in page order: id, slug, title, summary, status, year and stack",
  effect: "read",
  permission: "admin:read",
  input: z.object({}),
  run: async ({ supabase }) => ({ data: { projects: await adminListProjects(supabase) } }),
});

export const getProject = defineOp({
  name: "get_project",
  about: "Read one project in full, by id or slug: its MDX page, images, links and tags",
  effect: "read",
  permission: "admin:read",
  input: byIdOrSlug,
  run: async ({ supabase }, { id, slug }) => {
    const { data, error } = id
      ? await supabase.from("projects").select("*").eq("id", id).maybeSingle()
      : await supabase.from("projects").select("*").eq("slug", slug!).maybeSingle();
    if (error) throw dbError(error);
    if (!data) throw new OpError("No such project");
    return { data };
  },
});

export const saveProject = defineOp({
  name: "save_project",
  about:
    "Create a project, or change one by id giving only the fields that change. A new project needs a title and summary; its slug defaults from the title and it starts as a draft",
  effect: "write",
  permission: "projects:write",
  input: saveInput(projectSchema),
  run: async ({ supabase }, { id, ...given }) => {
    let current: Partial<ProjectFields> = NEW_PROJECT;
    if (id) {
      const p = await adminGetProject(id, supabase);
      if (!p) throw new OpError("No such project");
      current = {
        title: p.title,
        slug: p.slug,
        summary: p.summary,
        description: p.description ?? "",
        content: p.content ?? "",
        tech_stack: p.tech_stack,
        topics: p.topics ?? [],
        cover_image_url: p.cover_image_url ?? "",
        page_image_url: p.page_image_url ?? "",
        github_url: p.github_url ?? "",
        live_url: p.live_url ?? "",
        featured: p.featured,
        sort_order: p.sort_order,
        year: p.year,
        status: p.status,
      };
    }
    const merged = { ...current, ...defined(given) };
    if (!merged.slug && merged.title) merged.slug = slugify(merged.title);
    const fields = parseOr(projectSchema, merged);
    const row = {
      ...fields,
      description: fields.description || null,
      content: fields.content || null,
      cover_image_url: fields.cover_image_url || null,
      page_image_url: fields.page_image_url || null,
      github_url: fields.github_url || null,
      live_url: fields.live_url || null,
    };

    const query = id
      ? supabase.from("projects").update(row).eq("id", id).select("id, slug")
      : supabase.from("projects").insert(row).select("id, slug");
    const { data, error } = await query.single();
    if (error) throw dbError(error, { "23505": "Slug already in use" });
    return {
      data,
      revalidate: { tags: [CACHE_TAGS.projects, CACHE_TAGS.project(data.slug)] },
    };
  },
});

export const deleteProject = defineOp({
  name: "delete_project",
  about: "Delete a project for good. To hide one instead, save it with status archived",
  effect: "write",
  permission: "projects:write",
  destructive: true,
  input: z.object({ id: idSchema }),
  run: async ({ supabase }, { id }) => {
    const { error } = await supabase.from("projects").delete().eq("id", id);
    if (error) throw dbError(error);
    return { data: { id }, revalidate: { tags: [CACHE_TAGS.projects] } };
  },
});

export const readGithubRepo = defineOp({
  name: "read_github_repo",
  about:
    "Read a public GitHub repository (owner/repo or a github.com link) to start a project from: its name, description, homepage, topics, main languages and the year it began. Changes nothing",
  effect: "read",
  permission: "admin:read",
  input: z.object({ repo: z.string().trim().min(1).describe("owner/repo or a github.com URL") }),
  run: async (_ctx, { repo }) => {
    const result = await fetchRepo(repo);
    if (!result.ok) throw new OpError(result.error);
    return { data: result.repo };
  },
});
