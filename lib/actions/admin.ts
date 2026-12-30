"use server";

// The admin pages' writes. Each is a thin wrapper over its operation in
// lib/ops, which the admin MCP (/mcp) runs too, so the two never differ.

import type { z } from "zod";

import type { ActionResult as Result } from "@/lib/actions/result";
import { runAction } from "@/lib/actions/run";
import * as comments from "@/lib/ops/comments";
import type { ExperienceFields } from "@/lib/experience";
import * as experience from "@/lib/ops/experience";
import * as papers from "@/lib/ops/papers";
import * as posts from "@/lib/ops/posts";
import * as projects from "@/lib/ops/projects";
import * as settings from "@/lib/ops/settings";
import * as site from "@/lib/ops/site";
import * as tags from "@/lib/ops/tags";
import type {
  chatSettingsSchema,
  profileSettingsSchema,
  seoSettingsSchema,
  socialLinksSchema,
} from "@/lib/settings";
import type { Operation } from "@/lib/ops/define";

// A declared alias, not a re-export: a "use server" file may only export
// async functions, and a type re-export is compiled as a value.
export type ActionResult = Result;

const run = (op: unknown, input: unknown, fallback: string) =>
  runAction(op as Operation, input, fallback);

/* ------------------------------- posts ---------------------------------- */

export type PostInput = posts.PostFields & { id?: string };

export async function upsertPost(input: PostInput): Promise<ActionResult> {
  return run(posts.savePost, input, "Could not save post");
}

export async function deletePost(id: string): Promise<ActionResult> {
  return run(posts.deletePost, { id }, "Could not delete post");
}

/* ------------------------------ projects -------------------------------- */

export type ProjectInput = projects.ProjectFields & { id?: string };

export async function upsertProject(input: ProjectInput): Promise<ActionResult> {
  return run(projects.saveProject, input, "Could not save project");
}

export async function deleteProject(id: string): Promise<ActionResult> {
  return run(projects.deleteProject, { id }, "Could not delete project");
}

/* ------------------------------ tag kinds ------------------------------- */

export type TagKindInput = Omit<z.input<typeof tags.tagKindSchema>, "mono" | "aliases"> & {
  id?: string;
  mono?: boolean;
  aliases?: string[];
};

export async function upsertTagKind(input: TagKindInput): Promise<ActionResult> {
  return run(tags.saveTagKind, input, "Could not save tag icon");
}

export async function deleteTagKind(id: string): Promise<ActionResult> {
  return run(tags.deleteTagKind, { id }, "Could not delete tag icon");
}

/**
 * Folds one kind into another: the dropped kind's name and aliases become
 * aliases of the kept one, then the dropped row goes. Its icon file is left
 * for the caller to remove.
 */
export async function mergeTagKinds(keepId: string, dropId: string): Promise<ActionResult> {
  return run(tags.mergeTagKinds, { keepId, dropId }, "Could not merge tag icons");
}

/* ------------------------------ research -------------------------------- */

export type PaperInput = papers.PaperFields & { id?: string };

export async function upsertPaper(input: PaperInput): Promise<ActionResult> {
  return run(papers.savePaper, input, "Could not save paper");
}

export async function deletePaper(id: string): Promise<ActionResult> {
  return run(papers.deletePaper, { id }, "Could not delete paper");
}

/* ----------------------------- experience ------------------------------- */

export type ExperienceInput = ExperienceFields & { id?: string };

export async function upsertExperience(input: ExperienceInput): Promise<ActionResult> {
  return run(experience.saveExperience, input, "Could not save record");
}

export async function deleteExperience(id: string): Promise<ActionResult> {
  return run(experience.deleteExperience, { id }, "Could not delete record");
}

export async function connectExperience(input: experience.Connections): Promise<ActionResult> {
  return run(experience.connectExperience, input, "Could not save the graph");
}

export type ExperienceKindInput = Omit<experience.ExperienceKindFields, "slug" | "sort_order"> & {
  id?: string;
};

export async function upsertExperienceKind(input: ExperienceKindInput): Promise<ActionResult> {
  return run(experience.saveExperienceKind, input, "Could not save kind");
}

export async function deleteExperienceKind(id: string): Promise<ActionResult> {
  return run(experience.deleteExperienceKind, { id }, "Could not delete kind");
}

/* ------------------------------ comments -------------------------------- */

export async function setCommentStatus(
  commentId: string,
  status: "visible" | "hidden",
): Promise<ActionResult> {
  return run(comments.setCommentStatus, { commentId, status }, "Could not update comment");
}

export async function hardDeleteComment(commentId: string): Promise<ActionResult> {
  return run(comments.deleteComment, { commentId }, "Could not delete comment");
}

/* ------------------------------ settings -------------------------------- */

export type SettingsInput =
  | { key: "profile"; value: z.infer<typeof profileSettingsSchema> }
  | { key: "social_links"; value: z.infer<typeof socialLinksSchema> }
  | { key: "seo"; value: z.infer<typeof seoSettingsSchema> }
  | { key: "chat"; value: z.infer<typeof chatSettingsSchema> };

export async function saveSettings(input: SettingsInput): Promise<ActionResult> {
  return run(settings.saveSettings, { [input.key]: input.value }, "Could not save settings");
}

/** The Settings editor saves all of them together. */
export async function saveAllSettings(input: {
  profile: z.infer<typeof profileSettingsSchema>;
  social_links: z.infer<typeof socialLinksSchema>;
  seo: z.infer<typeof seoSettingsSchema>;
  chat: z.infer<typeof chatSettingsSchema>;
}): Promise<ActionResult> {
  return run(settings.saveSettings, input, "Could not save settings");
}

/** The chat settings' "Check GitHub now". It also runs once an hour by itself. */
export async function checkGithub(): Promise<ActionResult> {
  return run(settings.checkGithub, {}, "GitHub couldn't be checked");
}

/* ------------------------------- refresh -------------------------------- */

/**
 * The "Refresh site" button: expires every cached read and every rendered
 * page at once, for edits made outside the admin (Supabase Studio, a script)
 * or anything else that looks stale.
 */
export async function refreshSite(): Promise<ActionResult> {
  return run(site.refreshSite, {}, "Could not refresh the site");
}
