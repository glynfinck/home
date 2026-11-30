import type { SupabaseClient } from "@supabase/supabase-js";

export type MediaItem = {
  path: string;
  name: string;
  folder: string;
  url: string;
  size: number | null;
  mimetype: string;
  createdAt: string | null;
};

/**
 * Every file in the public `media` bucket, walking folders (which come back
 * as id-less rows) up to three deep. Shared by the Media page and list_media.
 */
export async function listMediaFolder(
  supabase: SupabaseClient,
  prefix = "",
  depth = 0,
): Promise<MediaItem[]> {
  const { data, error } = await supabase.storage.from("media").list(prefix, { limit: 1000 });
  if (error) throw error;

  const items: MediaItem[] = [];
  for (const entry of data ?? []) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (!entry.id) {
      if (depth < 3) items.push(...(await listMediaFolder(supabase, path, depth + 1)));
      continue;
    }
    const metadata = entry.metadata as { size?: number; mimetype?: string } | null;
    items.push({
      path,
      name: entry.name,
      folder: prefix || "/",
      url: supabase.storage.from("media").getPublicUrl(path).data.publicUrl,
      size: metadata?.size ?? null,
      mimetype: metadata?.mimetype ?? "",
      createdAt: entry.created_at ?? null,
    });
  }
  return items;
}
