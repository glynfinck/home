import "server-only";

import { z } from "zod";

import { adminListTagKinds, adminStackTagCounts, adminTagOptions } from "@/lib/data/admin";
import { CACHE_TAGS } from "@/lib/data/settings";
import { tagKey } from "@/lib/tag-icons";
import { OpError, dbError, defineOp, defined, idSchema, parseOr, saveInput } from "@/lib/ops/define";

// Tag kinds: a logo for a technology tag (posts' and projects' tech_stack),
// matched case-insensitively by name or alias. Topics carry no logo.

export const tagKindSchema = z.object({
  name: z.string().trim().min(1, "Tag name is required").max(40),
  icon_url: z
    .string()
    .trim()
    .min(1, "Upload an icon first")
    .describe("Public URL of the logo (upload_media with folder kinds)"),
  mono: z.boolean().describe("A one-colour logo, drawn in the text colour so it shows in both themes"),
  aliases: z
    .array(z.string().trim().toLowerCase().min(1).max(40))
    .max(20)
    .describe("Other spellings that get the same logo"),
});

export const listTagKinds = defineOp({
  name: "list_tag_kinds",
  about:
    "List the technology tags with logos (name, icon URL, mono, aliases), every technology and topic in use, and how many posts and projects use each technology",
  effect: "read",
  permission: "admin:read",
  input: z.object({}),
  run: async ({ supabase }) => {
    const [kinds, stack, topics, counts] = await Promise.all([
      adminListTagKinds(supabase),
      adminTagOptions("stack", supabase),
      adminTagOptions("topics", supabase),
      adminStackTagCounts(supabase),
    ]);
    return {
      data: {
        kinds,
        technologies: stack.map((t) => ({ ...t, uses: counts[t.name] ?? 0 })),
        topics: topics.map((t) => t.name),
      },
    };
  },
});

export const saveTagKind = defineOp({
  name: "save_tag_kind",
  about:
    "Give a technology tag a logo, or change one by id giving only the fields that change. Refused when the name or an alias already belongs to another tag; merge_tag_kinds joins two",
  effect: "write",
  permission: "tags:write",
  input: saveInput(tagKindSchema),
  run: async ({ supabase }, { id, ...given }) => {
    let current: Partial<z.infer<typeof tagKindSchema>> = { mono: false, aliases: [] };
    if (id) {
      const { data: k, error } = await supabase.from("tag_kinds").select("*").eq("id", id).maybeSingle();
      if (error) throw dbError(error);
      if (!k) throw new OpError("No such tag icon");
      current = { name: k.name, icon_url: k.icon_url, mono: k.mono, aliases: k.aliases };
    }
    const fields = parseOr(tagKindSchema, { ...current, ...defined(given) });
    // Tags match kinds case-insensitively; stored lowercase like picker tags
    const row = { ...fields, name: fields.name.toLowerCase(), aliases: [...new Set(fields.aliases)] };

    // "tinah board" and "tinahboard" are the same tag on the site (both fold
    // to one tagKey), so a second kind for it would only fight the first.
    const { data: others, error: othersError } = await supabase.from("tag_kinds").select("id, name, aliases");
    if (othersError) throw dbError(othersError);
    const mine = new Set([row.name, ...row.aliases].map(tagKey).filter(Boolean));
    for (const other of others ?? []) {
      if (other.id === id) continue;
      const clash = [other.name, ...other.aliases].find((n) => mine.has(tagKey(n)));
      if (clash) {
        throw new OpError(
          `“${clash}” already has an icon under ${other.name}. Add it there as an alias, or merge the two.`,
        );
      }
    }

    const query = id
      ? supabase.from("tag_kinds").update(row).eq("id", id).select("id")
      : supabase.from("tag_kinds").insert(row).select("id");
    const { data, error } = await query.single();
    if (error) throw dbError(error, { "23505": "That tag already has an icon" });
    return { data, revalidate: { tags: [CACHE_TAGS.tagKinds] } };
  },
});

export const deleteTagKind = defineOp({
  name: "delete_tag_kind",
  about: "Take a technology tag's logo away (the tag stays on posts and projects, drawn without a logo)",
  effect: "write",
  permission: "tags:write",
  destructive: true,
  input: z.object({ id: idSchema }),
  run: async ({ supabase }, { id }) => {
    const { error } = await supabase.from("tag_kinds").delete().eq("id", id);
    if (error) throw dbError(error);
    return { data: { id }, revalidate: { tags: [CACHE_TAGS.tagKinds] } };
  },
});

/**
 * Folds one kind into another: the dropped kind's name and aliases become
 * aliases of the kept one, then the dropped row goes. Its icon file is left
 * for the caller to remove.
 */
export const mergeTagKinds = defineOp({
  name: "merge_tag_kinds",
  about:
    "Join two technology tags into one: the dropped tag's name and aliases become aliases of the kept one, which keeps its logo",
  effect: "write",
  permission: "tags:write",
  destructive: true,
  input: z.object({ keepId: idSchema, dropId: idSchema }),
  run: async ({ supabase }, { keepId, dropId }) => {
    if (keepId === dropId) throw new OpError("Pick two different icons");
    const { data, error } = await supabase.from("tag_kinds").select("id, name, aliases").in("id", [keepId, dropId]);
    if (error) throw dbError(error);
    const keep = data?.find((k) => k.id === keepId);
    const drop = data?.find((k) => k.id === dropId);
    if (!keep || !drop) throw new OpError("Icon not found");

    const aliases = [...new Set([...keep.aliases, drop.name, ...drop.aliases])].filter((a) => a !== keep.name);
    const { error: deleteError } = await supabase.from("tag_kinds").delete().eq("id", dropId);
    if (deleteError) throw dbError(deleteError);
    const { error: updateError } = await supabase.from("tag_kinds").update({ aliases }).eq("id", keepId);
    if (updateError) throw dbError(updateError);
    return { data: { id: keepId }, revalidate: { tags: [CACHE_TAGS.tagKinds] } };
  },
});
