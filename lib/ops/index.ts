import "server-only";

import * as charts from "@/lib/ops/charts";
import * as comments from "@/lib/ops/comments";
import type { Operation } from "@/lib/ops/define";
import * as experience from "@/lib/ops/experience";
import * as media from "@/lib/ops/media";
import * as papers from "@/lib/ops/papers";
import * as posts from "@/lib/ops/posts";
import * as projects from "@/lib/ops/projects";
import * as settings from "@/lib/ops/settings";
import * as site from "@/lib/ops/site";
import * as tags from "@/lib/ops/tags";

/**
 * Every admin operation, in the order an MCP client lists them. The admin
 * pages' server actions and /mcp both run these (docs: lib/ops/define.ts).
 */
export const OPERATIONS: readonly Operation[] = [
  site.siteOverview,
  site.siteAnalytics,
  site.refreshSite,
  posts.listPosts,
  posts.getPost,
  posts.savePost,
  posts.deletePost,
  projects.listProjects,
  projects.getProject,
  projects.saveProject,
  projects.deleteProject,
  projects.readGithubRepo,
  papers.listPapers,
  papers.getPaper,
  papers.savePaper,
  papers.deletePaper,
  experience.listExperience,
  experience.getExperience,
  experience.saveExperience,
  experience.deleteExperience,
  experience.connectExperience,
  experience.listExperienceKinds,
  experience.saveExperienceKind,
  experience.deleteExperienceKind,
  charts.listDatasets,
  charts.getDataset,
  charts.saveDataset,
  charts.importDatasetVersion,
  charts.rollbackDataset,
  charts.deleteDataset,
  charts.listCharts,
  charts.getChart,
  charts.saveChart,
  charts.deleteChart,
  tags.listTagKinds,
  tags.saveTagKind,
  tags.mergeTagKinds,
  tags.deleteTagKind,
  media.listMedia,
  media.uploadMedia,
  media.createUploadUrl,
  media.uploadPaperPdf,
  media.deleteMedia,
  settings.getSettings,
  settings.saveSettings,
  settings.checkGithub,
  comments.listComments,
  comments.setCommentStatus,
  comments.deleteComment,
  site.listShareLinks,
  site.createShareLink,
  site.deleteShareLink,
] as unknown as readonly Operation[];

export const operationByName = (name: string) => OPERATIONS.find((op) => op.name === name);
