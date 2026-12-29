import "server-only";

import { z } from "zod";

import { adminGetPaper, adminListPapers } from "@/lib/data/admin";
import { CACHE_TAGS } from "@/lib/data/settings";
import { slugify } from "@/lib/format";
import { highlightsSchema, parseHighlights } from "@/lib/highlights";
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

export const paperSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  slug: slugSchema,
  abstract: z.string().trim().min(1, "Abstract is required"),
  content: z.string().describe("An optional MDX write-up shown under the abstract"),
  pdf_path: z
    .string()
    .trim()
    .min(1, "Upload a PDF first")
    .describe("Path in the private research bucket, from upload_paper_pdf"),
  pdf_size_bytes: z.number().int().nullable(),
  topics: z.array(z.string().trim().min(1)).max(12),
  highlights: highlightsSchema,
  status: statusSchema,
  published_at: z.string().nullable().describe("ISO time; stamped on first publish when empty"),
});

export type PaperFields = z.infer<typeof paperSchema>;

export const listPapers = defineOp({
  name: "list_papers",
  about: "List every research paper, drafts too: id, slug, title, abstract, status and downloads",
  effect: "read",
  permission: "admin:read",
  input: z.object({}),
  run: async ({ supabase }) => ({ data: { papers: await adminListPapers(supabase) } }),
});

export const getPaper = defineOp({
  name: "get_paper",
  about: "Read one research paper in full, by id or slug",
  effect: "read",
  permission: "admin:read",
  input: byIdOrSlug,
  run: async ({ supabase }, { id, slug }) => {
    const { data, error } = id
      ? await supabase.from("research_papers").select("*").eq("id", id).maybeSingle()
      : await supabase.from("research_papers").select("*").eq("slug", slug!).maybeSingle();
    if (error) throw dbError(error);
    if (!data) throw new OpError("No such paper");
    return { data };
  },
});

export const savePaper = defineOp({
  name: "save_paper",
  about:
    "Create a research paper, or change one by id giving only the fields that change. A new paper needs a title, abstract and pdf_path (upload_paper_pdf first); it starts as a draft",
  effect: "write",
  permission: "papers:write",
  input: saveInput(paperSchema),
  run: async ({ supabase }, { id, ...given }) => {
    let current: Partial<PaperFields> = {
      content: "",
      pdf_size_bytes: null,
      topics: [],
      highlights: [],
      status: "draft",
      published_at: null,
    };
    if (id) {
      const p = await adminGetPaper(id, supabase);
      if (!p) throw new OpError("No such paper");
      current = {
        title: p.title,
        slug: p.slug,
        abstract: p.abstract,
        content: p.content ?? "",
        pdf_path: p.pdf_path,
        pdf_size_bytes: p.pdf_size_bytes,
        topics: p.topics,
        highlights: parseHighlights(p.highlights),
        status: p.status,
        published_at: p.published_at,
      };
    }
    const merged = { ...current, ...defined(given) };
    if (!merged.slug && merged.title) merged.slug = slugify(merged.title);
    const fields = parseOr(paperSchema, merged);
    const row = {
      ...fields,
      content: fields.content || null,
      published_at:
        fields.status === "published" && !fields.published_at
          ? new Date().toISOString()
          : fields.published_at,
    };

    const query = id
      ? supabase.from("research_papers").update(row).eq("id", id).select("id, slug")
      : supabase.from("research_papers").insert(row).select("id, slug");
    const { data, error } = await query.single();
    if (error) throw dbError(error, { "23505": "Slug already in use" });
    return {
      data,
      revalidate: {
        // "Referenced research" sections on posts
        tags: [CACHE_TAGS.research, CACHE_TAGS.paper(data.slug), CACHE_TAGS.posts],
      },
    };
  },
});

export const deletePaper = defineOp({
  name: "delete_paper",
  about: "Delete a research paper for good (its PDF file stays in storage). To hide one instead, save it with status archived",
  effect: "write",
  permission: "papers:write",
  destructive: true,
  input: z.object({ id: idSchema }),
  run: async ({ supabase }, { id }) => {
    const { error } = await supabase.from("research_papers").delete().eq("id", id);
    if (error) throw dbError(error);
    return { data: { id }, revalidate: { tags: [CACHE_TAGS.research, CACHE_TAGS.posts] } };
  },
});
