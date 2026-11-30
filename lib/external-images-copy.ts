import "server-only";

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  findExternalImages,
  isExternalImageUrl,
  ownOrigins,
  replaceExternalImages,
  type CopiedImage,
} from "@/lib/external-images";
import { slugify } from "@/lib/format";
import { profileSettingsSchema } from "@/lib/settings";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;

/** Same cap as the `media` bucket. */
const MAX_BYTES = 10 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 4;

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};

/** A copy that failed, with a sentence the admin can act on. */
export class ImageCopyError extends Error {}

/* ------------------------------ fetching -------------------------------- */

export function privateAddress(address: string): boolean {
  if (isIP(address) === 6) {
    const a = address.toLowerCase();
    if (a.startsWith("::ffff:")) return privateAddress(a.slice(7));
    return (
      a === "::" ||
      a === "::1" ||
      a.startsWith("fc") ||
      a.startsWith("fd") ||
      a.startsWith("fe8") ||
      a.startsWith("fe9") ||
      a.startsWith("fea") ||
      a.startsWith("feb")
    );
  }
  const [a, b] = address.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

/** Only public hosts: an image link must never reach into our own network. */
async function assertPublicHost(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ImageCopyError(`Only http and https images can be copied (${url.href}).`);
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true }).catch(() => {
        throw new ImageCopyError(`Couldn't find the site ${url.hostname}.`);
      });
  if (addresses.length === 0 || addresses.some((a) => privateAddress(a.address))) {
    throw new ImageCopyError(`${url.hostname} isn't a public site, so its image can't be copied.`);
  }
}

/** Read the type from the file's first bytes; servers often get it wrong. */
export function sniffType(bytes: Uint8Array): string | null {
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...bytes.subarray(from, to));
  if (bytes[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (ascii(0, 4) === "GIF8") return "image/gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(4, 8) === "ftyp" && /avi[fs]/.test(ascii(8, 12))) return "image/avif";
  const head = new TextDecoder().decode(bytes.subarray(0, 512)).trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!doctype svg[^>]*>\s*)?<svg[\s>]/i.test(head)) {
    return "image/svg+xml";
  }
  return null;
}

async function download(href: string): Promise<{ bytes: Uint8Array; type: string; url: URL }> {
  let url = new URL(href.startsWith("//") ? `https:${href}` : href);
  for (let hop = 0; ; hop++) {
    await assertPublicHost(url);
    let response: Response;
    try {
      response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { accept: "image/*", "user-agent": "glyn.dev media copier" },
        cache: "no-store",
      });
    } catch {
      throw new ImageCopyError(`Couldn't reach ${url.hostname} to copy ${href}.`);
    }
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      if (hop >= MAX_REDIRECTS) {
        throw new ImageCopyError(`${href} redirects too many times.`);
      }
      url = new URL(location, url);
      continue;
    }
    if (!response.ok || !response.body) {
      throw new ImageCopyError(
        `${url.hostname} answered ${response.status} for ${href}, so it couldn't be copied.`,
      );
    }

    const declared = Number(response.headers.get("content-length") ?? 0);
    if (declared > MAX_BYTES) {
      throw new ImageCopyError(`${href} is over 10 MB, too big for Media.`);
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        throw new ImageCopyError(`${href} is over 10 MB, too big for Media.`);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const type = sniffType(bytes);
    if (!type) throw new ImageCopyError(`${href} isn't an image Media can hold.`);
    return { bytes, type, url };
  }
}

/* ------------------------------- copying -------------------------------- */

/**
 * Download one outside image and store it in the `media` bucket next to the
 * figures uploaded by hand (`mdx/<time>-<name>.<ext>`). Returns its URL.
 */
export async function copyImageToMedia(supabase: Client, href: string): Promise<string> {
  const { bytes, type, url } = await download(href);
  const file = decodeURIComponent(url.pathname.split("/").pop() ?? "");
  const base = slugify(file.replace(/\.[a-z0-9]+$/i, "")).slice(0, 60) || "image";
  const path = `mdx/${Date.now()}-${base}.${EXTENSIONS[type]}`;

  const { error } = await supabase.storage
    .from("media")
    .upload(path, bytes, { contentType: type, upsert: false });
  if (error) {
    throw new ImageCopyError(`Couldn't store the copy of ${href} in Media: ${error.message}`);
  }
  return supabase.storage.from("media").getPublicUrl(path).data.publicUrl;
}

/**
 * Copy every outside image in a row's MDX fields and image fields into
 * Media, and return the row with the copies in place. Each URL is copied
 * once, however often it appears. Throws `ImageCopyError` if any copy fails,
 * so nothing is saved half-done.
 */
export async function localizeImages<T extends Record<string, unknown>>(
  supabase: Client,
  row: T,
  { mdx = [], urls = [] }: { mdx?: (keyof T)[]; urls?: (keyof T)[] },
): Promise<{ row: T; copied: CopiedImage[] }> {
  const own = ownOrigins();
  const wanted = new Set<string>();
  for (const key of mdx) {
    const value = row[key];
    if (typeof value === "string") {
      for (const m of findExternalImages(value, own)) wanted.add(m.url);
    }
  }
  for (const key of urls) {
    const value = row[key];
    if (typeof value === "string" && isExternalImageUrl(value, own)) wanted.add(value.trim());
  }
  if (wanted.size === 0) return { row, copied: [] };

  const copies = new Map<string, string>();
  for (const from of wanted) copies.set(from, await copyImageToMedia(supabase, from));

  const next: Record<string, unknown> = { ...row };
  for (const key of mdx) {
    const value = row[key];
    if (typeof value === "string") {
      next[key as string] = replaceExternalImages(value, own, copies);
    }
  }
  for (const key of urls) {
    const value = row[key];
    if (typeof value === "string") next[key as string] = copies.get(value.trim()) ?? value;
  }
  return {
    row: next as T,
    copied: [...copies].map(([from, to]) => ({ from, to })),
  };
}

/* -------------------------------- sweep --------------------------------- */

type Sweep = { table: string; id: string; copied: CopiedImage[] } | { table: string; id: string; error: string };

/**
 * Look through saved content for outside images and copy them into Media.
 * The admin copies on save; this catches edits made anywhere else (Supabase
 * Studio, SQL, a script). Runs with the service role from the revalidate
 * webhook. `table` narrows it to the table that just changed.
 */
export async function sweepExternalImages(supabase: Client, table?: string): Promise<Sweep[]> {
  const results: Sweep[] = [];
  const own = ownOrigins();
  const has = (text: string | null | undefined) =>
    !!text && findExternalImages(text, own).length > 0;
  const external = (url: string | null | undefined) => !!url && isExternalImageUrl(url, own);

  async function fix<T extends Record<string, unknown>>(
    name: string,
    id: string,
    row: T,
    fields: { mdx?: (keyof T)[]; urls?: (keyof T)[] },
    save: (row: T) => PromiseLike<{ error: { message: string } | null }>,
  ) {
    try {
      const { row: next, copied } = await localizeImages(supabase, row, fields);
      if (copied.length === 0) return;
      const { error } = await save(next);
      if (error) throw new Error(error.message);
      results.push({ table: name, id, copied });
    } catch (error) {
      results.push({
        table: name,
        id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const want = (name: string) => !table || table === name;

  if (want("posts")) {
    const { data } = await supabase.from("posts").select("id, content, cover_image_url");
    for (const row of data ?? []) {
      if (!has(row.content) && !external(row.cover_image_url)) continue;
      await fix("posts", row.id, row, { mdx: ["content"], urls: ["cover_image_url"] }, (next) =>
        supabase
          .from("posts")
          .update({ content: next.content, cover_image_url: next.cover_image_url })
          .eq("id", row.id),
      );
    }
  }

  if (want("projects")) {
    const { data } = await supabase
      .from("projects")
      .select("id, content, cover_image_url, page_image_url");
    for (const row of data ?? []) {
      if (!has(row.content) && !external(row.cover_image_url) && !external(row.page_image_url)) {
        continue;
      }
      await fix(
        "projects",
        row.id,
        row,
        { mdx: ["content"], urls: ["cover_image_url", "page_image_url"] },
        (next) =>
          supabase
            .from("projects")
            .update({
              content: next.content,
              cover_image_url: next.cover_image_url,
              page_image_url: next.page_image_url,
            })
            .eq("id", row.id),
      );
    }
  }

  if (want("research_papers")) {
    const { data } = await supabase.from("research_papers").select("id, content");
    for (const row of data ?? []) {
      if (!has(row.content)) continue;
      await fix("research_papers", row.id, row, { mdx: ["content"] }, (next) =>
        supabase.from("research_papers").update({ content: next.content }).eq("id", row.id),
      );
    }
  }

  if (want("tag_kinds")) {
    const { data } = await supabase.from("tag_kinds").select("id, icon_url");
    for (const row of data ?? []) {
      if (!external(row.icon_url)) continue;
      await fix("tag_kinds", row.id, row, { urls: ["icon_url"] }, (next) =>
        supabase.from("tag_kinds").update({ icon_url: next.icon_url }).eq("id", row.id),
      );
    }
  }

  if (want("site_settings")) {
    const { data } = await supabase
      .from("site_settings")
      .select("key, value")
      .eq("key", "profile")
      .maybeSingle();
    const parsed = data ? profileSettingsSchema.safeParse(data.value) : null;
    if (parsed?.success && has(parsed.data.about)) {
      const profile = parsed.data;
      await fix("site_settings", "profile", profile, { mdx: ["about"] }, (next) =>
        supabase.from("site_settings").update({ value: next }).eq("key", "profile"),
      );
    }
  }

  return results;
}
