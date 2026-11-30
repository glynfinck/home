import "server-only";

import { z } from "zod";

import { slugify } from "@/lib/format";
import { mediaPathFromPublicUrl } from "@/lib/media-path";
import { listMediaFolder } from "@/lib/media-list";
import { OpError, dbError, defineOp } from "@/lib/ops/define";

// Files in Supabase Storage: the public `media` bucket (images, the resume,
// chart JSON, tag logos) and the private `research` bucket (paper PDFs).
// Uploads run as the admin, so storage's own admin-only policies decide.

/** What the public bucket takes (its allowed_mime_types), by extension. */
const MEDIA_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  svg: "image/svg+xml",
  pdf: "application/pdf",
  json: "application/json",
};
const EXTENSIONS: Record<string, string> = Object.fromEntries(
  Object.entries(MEDIA_TYPES).map(([ext, type]) => [type, ext === "jpeg" ? "jpg" : ext]),
);

const MEDIA_MAX_BYTES = 10 * 1024 * 1024; // the media bucket's file_size_limit
const PDF_MAX_BYTES = 50 * 1024 * 1024; // the research bucket's

const FOLDERS = ["mdx", "covers", "projects", "files", "kinds"] as const;

const sourceSchema = {
  url: z
    .string()
    .url()
    .optional()
    .describe("A public http(s) URL to copy the file from"),
  base64: z
    .string()
    .optional()
    .describe("Or the file's bytes in base64 (keep it small: a request carries about 3 MB at most)"),
  filename: z
    .string()
    .trim()
    .optional()
    .describe("Name for the stored file, e.g. loss-curve.png. Defaults to the URL's file name"),
};

type Loaded = { bytes: Uint8Array; type: string; name: string };

/** No fetching our own network: only plain public hosts. */
function publicHost(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  if (!["http:", "https:"].includes(url.protocol)) return false;
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return false;
  if (/^\[/.test(host)) return false; // IPv6 literals
  const ip = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (ip) {
    const [a, b] = [Number(ip[1]), Number(ip[2])];
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) {
      return false;
    }
  }
  return true;
}

async function load(
  { url, base64, filename }: { url?: string; base64?: string; filename?: string },
  maxBytes: number,
): Promise<Loaded> {
  if (!url === !base64) throw new OpError("Give either a url or base64, not both");
  if (base64) {
    const bytes = new Uint8Array(Buffer.from(base64.replace(/^data:[^,]*,/, ""), "base64"));
    if (bytes.byteLength === 0) throw new OpError("The base64 is empty");
    if (bytes.byteLength > maxBytes) throw new OpError(`The file is over ${maxBytes / 1024 / 1024} MB`);
    const name = filename || "file";
    return { bytes, type: typeFor(name, base64.match(/^data:([^;,]+)/)?.[1]), name };
  }
  const target = new URL(url!);
  if (!publicHost(target)) throw new OpError("Only public http(s) addresses can be copied");
  let res: Response;
  try {
    res = await fetch(target, { redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new OpError("Couldn't reach that address");
  }
  if (!res.ok) throw new OpError(`That address answered ${res.status}`);
  const length = Number(res.headers.get("content-length") ?? 0);
  if (length > maxBytes) throw new OpError(`The file is over ${maxBytes / 1024 / 1024} MB`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength > maxBytes) throw new OpError(`The file is over ${maxBytes / 1024 / 1024} MB`);
  const fromUrl = decodeURIComponent(target.pathname.split("/").pop() ?? "") || "file";
  const name = filename || fromUrl;
  return { bytes, type: typeFor(name, res.headers.get("content-type")), name };
}

/** The file's type: what it says it is when we take that, else its extension's. */
function typeFor(name: string, declared?: string | null): string {
  const clean = declared?.split(";")[0].trim().toLowerCase();
  if (clean && EXTENSIONS[clean]) return clean;
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return MEDIA_TYPES[ext] ?? clean ?? "application/octet-stream";
}

/** `<prefix>/<timestamp>-<slug>.<ext>`, the same names the admin's uploads get. */
function objectPath(prefix: string, name: string, type: string) {
  const dot = name.lastIndexOf(".");
  const base = slugify(dot > 0 ? name.slice(0, dot) : name) || "file";
  return `${prefix}/${Date.now()}-${base}.${EXTENSIONS[type] ?? "bin"}`;
}

export const listMedia = defineOp({
  name: "list_media",
  about: "List the files in the public media bucket, newest first: path, public URL, size and type. Optionally only one folder",
  effect: "read",
  input: z.object({
    folder: z.string().trim().optional().describe("Only this folder, e.g. covers, projects, mdx, files, kinds"),
  }),
  run: async ({ supabase }, { folder }) => {
    const items = await listMediaFolder(supabase, folder ?? "");
    items.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
    return { data: { files: items } };
  },
});

export const uploadMedia = defineOp({
  name: "upload_media",
  about:
    "Put an image, PDF or JSON file in the public media bucket, copied from a URL or given as base64, and get its public URL to use in posts, projects, covers or tag logos. Every image on the site should live here, never on another host. Folders: mdx (images in post and project bodies), covers (post covers), projects (project card and page images), files (PDFs, JSON), kinds (tag logos). Up to 10 MB",
  effect: "write",
  additive: true,
  input: z.object({
    ...sourceSchema,
    folder: z.enum(FOLDERS).default("mdx"),
  }),
  run: async ({ supabase }, input) => {
    const file = await load(input, MEDIA_MAX_BYTES);
    if (!EXTENSIONS[file.type]) {
      throw new OpError(`The media bucket doesn't take ${file.type} files. It takes ${Object.keys(EXTENSIONS).join(", ")}`);
    }
    const path = objectPath(input.folder, file.name, file.type);
    const { error } = await supabase.storage
      .from("media")
      .upload(path, file.bytes, { upsert: false, contentType: file.type });
    if (error) throw new OpError(error.message);
    const url = supabase.storage.from("media").getPublicUrl(path).data.publicUrl;
    return { data: { path, url, size: file.bytes.byteLength, type: file.type } };
  },
});

export const deleteMedia = defineOp({
  name: "delete_media",
  about:
    "Delete a file from the public media bucket for good, by its path or public URL. Anything still pointing at it breaks",
  effect: "write",
  destructive: true,
  input: z.object({ path: z.string().trim().min(1).describe("Path in the bucket (from list_media) or its public URL") }),
  run: async ({ supabase }, { path }) => {
    const objectPath = path.startsWith("http") ? mediaPathFromPublicUrl(path) : path.replace(/^\/+/, "");
    if (!objectPath) throw new OpError("That URL isn't in the media bucket");
    const { data, error } = await supabase.storage.from("media").remove([objectPath]);
    if (error) throw new OpError(error.message);
    if (!data || data.length === 0) throw new OpError("No such file");
    return { data: { path: objectPath } };
  },
});

export const uploadPaperPdf = defineOp({
  name: "upload_paper_pdf",
  about:
    "Put a research paper's PDF in the private research bucket, from a URL or base64, and get the pdf_path and pdf_size_bytes to save on the paper with save_paper. Up to 50 MB (by URL; base64 carries about 3 MB)",
  effect: "write",
  additive: true,
  input: z.object(sourceSchema),
  run: async ({ supabase }, input) => {
    const file = await load({ ...input, filename: input.filename || "paper.pdf" }, PDF_MAX_BYTES);
    const isPdf = new TextDecoder().decode(file.bytes.slice(0, 5)) === "%PDF-";
    if (!isPdf) throw new OpError("That file isn't a PDF");
    const path = `papers/${Date.now()}.pdf`;
    const { error } = await supabase.storage
      .from("research")
      .upload(path, file.bytes, { upsert: false, contentType: "application/pdf" });
    if (error) throw dbError({ message: error.message });
    return { data: { pdf_path: path, pdf_size_bytes: file.bytes.byteLength } };
  },
});
