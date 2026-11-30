"use server";

// The admin pages' storage work, over the operations in lib/ops/media.ts.
// The browser holds no storage rights of its own: it lists and deletes
// through these, and uploads to the signed URL createUpload hands it.

import type { MediaItem } from "@/lib/media-list";
import type { Operation } from "@/lib/ops/define";
import * as media from "@/lib/ops/media";
import { runForData } from "@/lib/actions/run";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export type UploadTicket = {
  bucket: "media" | "research";
  path: string;
  token: string;
  type: string;
  url?: string;
};

export async function createUpload(input: {
  bucket: "media" | "research";
  folder?: string;
  filename: string;
  type?: string;
  size: number;
}): Promise<Result<UploadTicket>> {
  return runForData<UploadTicket>(media.createUploadUrl as unknown as Operation, input, "Could not start the upload");
}

export async function listMediaFiles(): Promise<Result<MediaItem[]>> {
  const result = await runForData<{ files: MediaItem[] }>(
    media.listMedia as unknown as Operation,
    {},
    "Could not list media",
  );
  return result.ok ? { ok: true, data: result.data.files } : result;
}

export async function deleteMediaFile(path: string): Promise<Result<{ path: string }>> {
  return runForData<{ path: string }>(media.deleteMedia as unknown as Operation, { path }, "Could not delete the file");
}
