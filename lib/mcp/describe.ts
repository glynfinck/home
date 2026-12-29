import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/** What a held request would remove, in words: "the post “Mean reversion…”". */
export async function describeRequest(operation: string, input: Record<string, unknown>): Promise<string[]> {
  const db = createAdminClient();
  const id = typeof input.id === "string" ? input.id : "";
  const one = async (table: string, column: string, rowId: string) => {
    const { data } = await db.from(table as "posts").select(column as "title").eq("id", rowId).maybeSingle();
    const value = (data as Record<string, unknown> | null)?.[column];
    return typeof value === "string" ? value : null;
  };
  const named = async (noun: string, table: string, column: string, rowId = id) => {
    const name = await one(table, column, rowId);
    return name ? `the ${noun} “${name}”` : `a ${noun} that no longer exists`;
  };
  switch (operation) {
    case "delete_post":
      return [await named("post", "posts", "title"), "its comments"];
    case "delete_project":
      return [await named("project", "projects", "title")];
    case "delete_paper":
      return [await named("paper", "research_papers", "title")];
    case "delete_experience":
      return [await named("experience record", "experience", "title"), "its proof links"];
    case "delete_experience_kind":
      return [await named("kind of experience record", "experience_kinds", "name")];
    case "delete_dataset":
      return [await named("dataset", "datasets", "name"), "every version of its data"];
    case "delete_chart":
      return [await named("chart", "charts", "title")];
    case "delete_tag_kind":
      return [`the logo for ${await named("tag", "tag_kinds", "name")}`];
    case "merge_tag_kinds":
      return [
        `${await named("tag", "tag_kinds", "name", String(input.dropId))}, folded into ${await named("tag", "tag_kinds", "name", String(input.keepId))}`,
      ];
    case "delete_share_link":
      return [await named("share link", "share_links", "label")];
    case "delete_comment": {
      const body = await one("comments", "body", String(input.commentId));
      return [body ? `the comment “${body.length > 120 ? `${body.slice(0, 117)}…` : body}” and its replies` : "a comment that no longer exists"];
    }
    case "delete_media":
      return [`the file ${String(input.path)}`];
    default:
      return [];
  }
}
