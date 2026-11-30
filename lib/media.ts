"use client";

import { createClient } from "@/lib/supabase/client";
import { createUpload } from "@/lib/actions/media";

/** Image mime types the public `media` bucket accepts (mirrors bucket config). */
export const MEDIA_IMAGE_ACCEPT =
  "image/png,image/jpeg,image/webp,image/avif,image/gif,image/svg+xml";

/** Human-readable default alt text from a file name ("loss-curve.png" → "loss curve"). */
export function altFromFileName(name: string): string {
  return name
    .replace(/\.[^.]+$/, "")
    .replace(/^\d{10,}-/, "")
    .replace(/[-_]+/g, " ")
    .replace(/"/g, "")
    .trim();
}

export { mediaPathFromPublicUrl } from "@/lib/media-path";

/**
 * Upload from the admin's browser. The site hands out a one-time signed URL
 * (create_upload_url), and the file goes straight to storage with it, so a
 * big file never passes through the app. Objects get a timestamped, slugged
 * name so replacements never fight the CDN cache.
 */
async function uploadWithTicket(
  file: File,
  bucket: "media" | "research",
  folder: string,
): Promise<string> {
  const ticket = await createUpload({
    bucket,
    folder,
    filename: file.name,
    type: file.type || undefined,
    size: file.size,
  });
  if (!ticket.ok) throw new Error(ticket.error);
  const { path, token, type } = ticket.data;
  const { error } = await createClient()
    .storage.from(bucket)
    .uploadToSignedUrl(path, token, file, { contentType: type });
  if (error) throw error;
  return path;
}

/**
 * Upload to the public `media` bucket and return its public URL; `download`
 * bakes a content-disposition filename into it so links save the file
 * instead of opening it inline.
 */
export async function uploadToMediaBucket(
  file: File,
  prefix: string,
  { download }: { download?: string } = {},
): Promise<string> {
  const path = await uploadWithTicket(file, "media", prefix);
  const { data } = createClient()
    .storage.from("media")
    .getPublicUrl(path, download ? { download } : undefined);
  return data.publicUrl;
}

/** Upload a paper's PDF to the private `research` bucket; returns its path. */
export function uploadToResearchBucket(file: File): Promise<string> {
  return uploadWithTicket(file, "research", "papers");
}
