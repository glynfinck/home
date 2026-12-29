import "server-only";

import { z } from "zod";

import { adminListExperience, adminListExperienceKinds } from "@/lib/data/admin";
import { CACHE_TAGS } from "@/lib/data/settings";
import {
  MAX_PARTS,
  NEW_RECORD,
  adminOrder,
  cleanStory,
  endsAfter,
  evidenceSchema,
  experienceDateSchema,
  experienceFields,
  keyedParts,
  kindPartSchema,
  proofOf,
  storySchema,
  type ExperienceFields,
  type ExperienceKind,
  type ExperienceRecord,
} from "@/lib/experience";
import { slugify } from "@/lib/format";
import { highlightsSchema } from "@/lib/highlights";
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

// Experience records: one per thing Glyn could be asked about in an
// interview. Everything in a record is written to be public, so there is no
// field for private notes, and these descriptions say so to Claude too.

const REVALIDATE = { tags: [CACHE_TAGS.experience] };

export const experienceSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  slug: slugSchema.describe("The record's address on the page: /experience#slug"),
  kind: z
    .string()
    .trim()
    .min(1, "Pick a kind")
    .describe("The slug of a kind from list_experience_kinds: role, project, improvement…"),
  summary: z
    .string()
    .trim()
    .min(1, "Write one line that says what it was")
    .max(160)
    .describe("One line that says what it was, best under 90 characters"),
  organisation: z.string().trim().max(80).describe("Company or school, or empty"),
  date: experienceDateSchema.describe(
    "2026-07, or 2026 when the month isn't known. When it started for a job or degree, when it finished for anything else",
  ),
  ended: experienceDateSchema.nullable().describe("When a job or degree ended, or null"),
  parent_id: idSchema
    .nullable()
    .describe("The id of the job or degree it happened at, or null for his own time"),
  story: storySchema.describe(
    "What the row says when opened, one entry per part of the kind, about 150 words in all. Empty parts are skipped",
  ),
  team_size: z
    .number()
    .int()
    .min(1)
    .max(10000)
    .nullable()
    .describe("How many people did it, Glyn included, or null when unknown"),
  highlights: highlightsSchema.describe("Up to four short figures: a label and a value"),
  tech_stack: z
    .array(z.string().trim().min(1))
    .max(20)
    .describe("Technologies. Leave empty to use the linked project's"),
  topics: z.array(z.string().trim().min(1)).max(12),
  keywords: z
    .array(z.string().trim().min(1).max(60))
    .max(40)
    .describe("Other words people would search for: KX, time-series database"),
  project_id: idSchema.nullable().describe("The project page it is about, which lends its links and stack"),
  paper_id: idSchema.nullable().describe("The research paper it is about"),
  post_id: idSchema.nullable().describe("A blog post that tells it at length (detail, not proof)"),
  links: z
    .array(evidenceSchema)
    .max(8)
    .describe("Proof anyone can open outside glyn.dev. The list given replaces the one there"),
  status: statusSchema,
});

/** Refuses a parent that isn't there, or that already sits under this record. */
function checkParent(records: ExperienceRecord[], id: string | undefined, parentId: string) {
  const byId = new Map(records.map((r) => [r.id, r]));
  const parent = byId.get(parentId);
  if (!parent) throw new OpError("The record it sits under no longer exists");
  const seen = new Set<string>();
  for (let at: ExperienceRecord | undefined = parent; at && !seen.has(at.id); ) {
    if (at.id === id) {
      throw new OpError(
        parent.id === id
          ? "A record can't sit under itself"
          : `“${parent.title}” already sits under this record, so it can't go above it`,
      );
    }
    seen.add(at.id);
    at = at.parent_id ? byId.get(at.parent_id) : undefined;
  }
}

/** Refuses a kind that doesn't exist, and a story part no kind has (a typo in its key). */
function checkKind(kinds: ExperienceKind[], fields: ExperienceFields, current?: ExperienceRecord) {
  const kind = kinds.find((k) => k.slug === fields.kind);
  if (!kind) {
    throw new OpError(`No kind called “${fields.kind}”. There is ${kinds.map((k) => k.slug).join(", ")}`);
  }
  // Parts of other kinds are fine: a record keeps its words when its kind changes.
  const known = new Set([
    ...kinds.flatMap((k) => k.parts.map((p) => p.key)),
    ...(current?.story ?? []).map((s) => s.part),
  ]);
  const unknown = fields.story.find((s) => !known.has(s.part));
  if (unknown) {
    throw new OpError(
      `No part called “${unknown.part}”. A ${kind.name.toLowerCase()} has ${kind.parts.map((p) => p.key).join(", ")}`,
    );
  }
  return kind;
}

export const listExperience = defineOp({
  name: "list_experience",
  about:
    "List every experience record, drafts too, in the order the page shows them, archived ones last: id, slug, kind, title, one line, dates, what it sits under, status and whether a visitor can check it",
  effect: "read",
  permission: "admin:read",
  input: z.object({}),
  run: async ({ supabase }) => {
    const [records, kinds] = await Promise.all([
      adminListExperience(supabase),
      adminListExperienceKinds(supabase),
    ]);
    const titles = new Map(records.map((r) => [r.id, r.title]));
    return {
      data: {
        records: adminOrder(records, kinds).map(({ rec }) => ({
          id: rec.id,
          slug: rec.slug,
          kind: rec.kind,
          title: rec.title,
          summary: rec.summary,
          organisation: rec.organisation,
          date: rec.date,
          ended: rec.ended,
          under: rec.parent_id ? { id: rec.parent_id, title: titles.get(rec.parent_id) } : null,
          status: rec.status,
          proof: proofOf(rec).links.length > 0 ? "checkable" : "own account",
        })),
      },
    };
  },
});

export const getExperience = defineOp({
  name: "get_experience",
  about:
    "Read one experience record in full, by id or slug: its story, figures, stack, keywords, linked pages and proof",
  effect: "read",
  permission: "admin:read",
  input: byIdOrSlug,
  run: async ({ supabase }, { id, slug }) => {
    const records = await adminListExperience(supabase);
    const record = records.find((r) => (id ? r.id === id : r.slug === slug));
    if (!record) throw new OpError("No such experience record");
    return { data: record };
  },
});

export const saveExperience = defineOp({
  name: "save_experience",
  about:
    "Create an experience record (a job, project, improvement, competition, degree…), or change one by id giving only the fields that change. A new one needs a title, kind, summary and date; its slug defaults from the title and it starts as a draft. Everything in it is written to be public",
  effect: "write",
  permission: "experience:write",
  input: saveInput(experienceSchema),
  run: async ({ supabase }, { id, ...given }) => {
    const [records, kinds] = await Promise.all([
      adminListExperience(supabase),
      adminListExperienceKinds(supabase),
    ]);
    const current = id ? records.find((r) => r.id === id) : undefined;
    if (id && !current) throw new OpError("No such experience record");

    const merged: Partial<ExperienceFields> = {
      ...(current ? experienceFields(current) : NEW_RECORD),
      ...defined(given),
    };
    if (!merged.slug && merged.title) merged.slug = slugify(merged.title);
    const { links, ...fields } = parseOr(experienceSchema, merged);

    const kind = checkKind(kinds, { ...fields, links }, current);
    if (fields.parent_id) checkParent(records, id, fields.parent_id);
    if (kind.career && fields.ended && !endsAfter(fields.date, fields.ended)) {
      throw new OpError("It can't have ended before it started");
    }

    const row = {
      ...fields,
      organisation: fields.organisation || null,
      // Only a job or a degree runs from one date to another.
      ended: kind.career ? fields.ended : null,
      story: cleanStory(fields.story),
    };
    const query = id
      ? supabase.from("experience").update(row).eq("id", id).select("id, slug")
      : supabase.from("experience").insert(row).select("id, slug");
    const { data, error } = await query.single();
    if (error) {
      throw dbError(error, {
        "23505": "Slug already in use",
        "23503": "The project, paper or post it links to no longer exists",
      });
    }

    // Links are matched by address, so one that stays keeps its row. New and
    // reworded ones go in before old ones come out: if this stops half-way,
    // the record has a link too many rather than one missing.
    if (links.length > 0) {
      const byUrl = new Map(links.map((l) => [l.url, l]));
      const { error: addError } = await supabase.from("experience_evidence").upsert(
        [...byUrl.values()].map((l, i) => ({ ...l, experience_id: data.id, sort_order: i })),
        { onConflict: "experience_id,url" },
      );
      if (addError) throw dbError(addError);
    }
    const gone = (current?.links ?? []).filter((old) => !links.some((l) => l.url === old.url));
    if (gone.length > 0) {
      const { error: dropError } = await supabase
        .from("experience_evidence")
        .delete()
        .eq("experience_id", data.id)
        .in("url", gone.map((l) => l.url));
      if (dropError) throw dbError(dropError);
    }

    return { data, revalidate: REVALIDATE };
  },
});

export const deleteExperience = defineOp({
  name: "delete_experience",
  about:
    "Delete an experience record and its proof links for good. Refused while other records sit under it. To hide one instead, save it with status archived",
  effect: "write",
  permission: "experience:write",
  destructive: true,
  input: z.object({ id: idSchema }),
  run: async ({ supabase }, { id }) => {
    const { error } = await supabase.from("experience").delete().eq("id", id);
    if (error) {
      throw dbError(error, {
        "23503": "Other records sit under this one. Move or delete those first",
      });
    }
    return { data: { id }, revalidate: REVALIDATE };
  },
});

/* -------------------------------- kinds --------------------------------- */

export const experienceKindSchema = z.object({
  name: z.string().trim().min(1, "Give the kind a name").max(32),
  slug: slugSchema.describe("What records call it. Defaults from the name"),
  career: z
    .boolean()
    .describe("On the career line, for jobs and degrees. Off for things he did or made"),
  parts: z
    .array(
      kindPartSchema.extend({
        key: kindPartSchema.shape.key
          .optional()
          .describe("Leave out for a new part. Give the existing key when rewording a label"),
      }),
    )
    .min(1, "A kind needs at least one part")
    .max(MAX_PARTS)
    .describe("The parts its records' stories have, in order. The list given replaces the one there"),
  sort_order: z.number().int().describe("Lower comes first in the kind picker"),
});

export type ExperienceKindFields = z.infer<typeof experienceKindSchema>;

export const listExperienceKinds = defineOp({
  name: "list_experience_kinds",
  about:
    "List the kinds an experience record can be (job, project, improvement…): each one's slug, the parts its story has, whether it sits on the career line, and how many records use it",
  effect: "read",
  permission: "admin:read",
  input: z.object({}),
  run: async ({ supabase }) => ({ data: { kinds: await adminListExperienceKinds(supabase) } }),
});

export const saveExperienceKind = defineOp({
  name: "save_experience_kind",
  about:
    "Add a kind of experience record, such as a talk or volunteering, or change one by id giving only the fields that change. A new kind needs a name and the parts of its story",
  effect: "write",
  permission: "experience:write",
  input: saveInput(experienceKindSchema),
  run: async ({ supabase }, { id, ...given }) => {
    const kinds = await adminListExperienceKinds(supabase);
    const current = id ? kinds.find((k) => k.id === id) : undefined;
    if (id && !current) throw new OpError("No such kind");

    const last = kinds.reduce((max, k) => Math.max(max, k.sort_order), 0);
    const merged: Partial<ExperienceKindFields> = {
      ...(current
        ? {
            name: current.name,
            slug: current.slug,
            career: current.career,
            parts: current.parts,
            sort_order: current.sort_order,
          }
        : { career: false, sort_order: last + 1 }),
      ...defined(given),
    };
    if (!merged.slug && merged.name) merged.slug = slugify(merged.name);
    const fields = parseOr(experienceKindSchema, merged);
    const labels = fields.parts.map((p) => p.label.toLowerCase());
    if (new Set(labels).size < labels.length) throw new OpError("Two parts have the same label");
    const keys = fields.parts.flatMap((p) => p.key ?? []);
    if (new Set(keys).size < keys.length) throw new OpError("Two parts have the same key");

    const row = { ...fields, parts: keyedParts(fields.parts, current?.parts) };
    const query = id
      ? supabase.from("experience_kinds").update(row).eq("id", id).select("id, slug")
      : supabase.from("experience_kinds").insert(row).select("id, slug");
    const { data, error } = await query.single();
    if (error) throw dbError(error, { "23505": "There is already a kind with that name" });
    return { data, revalidate: REVALIDATE };
  },
});

export const deleteExperienceKind = defineOp({
  name: "delete_experience_kind",
  about: "Delete a kind of experience record for good. Refused while any record uses it",
  effect: "write",
  permission: "experience:write",
  destructive: true,
  input: z.object({ id: idSchema }),
  run: async ({ supabase }, { id }) => {
    const { error } = await supabase.from("experience_kinds").delete().eq("id", id);
    if (error) {
      throw dbError(error, { "23503": "Records still use this kind. Give them another one first" });
    }
    return { data: { id }, revalidate: REVALIDATE };
  },
});
