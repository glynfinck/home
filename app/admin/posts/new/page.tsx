import { PostEditor } from "@/components/admin/post-editor";
import { adminListCharts, adminListPapers, adminTagOptions } from "@/lib/data/admin";

export default async function NewPostPage() {
  const [papers, charts, tagOptions, stackOptions] = await Promise.all([
    adminListPapers(),
    adminListCharts(),
    adminTagOptions("topics"),
    adminTagOptions("stack"),
  ]);

  return (
    <PostEditor
      initial={{
        title: "",
        slug: "",
        excerpt: "",
        content: "",
        cover_image_url: "",
        tags: [],
        tech_stack: [],
        status: "draft",
        published_at: null,
        paperIds: [],
      }}
      papers={papers.map((p) => ({ id: p.id, slug: p.slug, title: p.title, abstract: p.abstract }))}
      charts={charts.map((c) => ({ slug: c.slug, title: c.title }))}
      tagOptions={tagOptions}
      stackOptions={stackOptions}
    />
  );
}
