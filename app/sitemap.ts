import type { MetadataRoute } from "next";

import { hasExperience } from "@/lib/data/experience";
import { getAllTags, getPublishedPosts } from "@/lib/data/posts";
import { getPublishedProjects } from "@/lib/data/projects";
import { getPublishedPapers } from "@/lib/data/research";
import { getSeoSettings } from "@/lib/data/settings";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [seo, posts, projects, papers, tags, experience] = await Promise.all([
    getSeoSettings(),
    getPublishedPosts(),
    getPublishedProjects(),
    getPublishedPapers(),
    getAllTags(),
    hasExperience(),
  ]);

  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? seo.url).replace(/\/$/, "");

  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/projects",
    "/blog",
    "/research",
    ...(experience ? ["/experience"] : []),
    "/about",
  ].map((path) => ({
    url: `${base}${path}`,
    changeFrequency: "weekly",
    priority: path === "" ? 1 : 0.7,
  }));

  return [
    ...staticRoutes,
    ...posts.map((post) => ({
      url: `${base}/blog/${post.slug}`,
      lastModified: post.updated_at,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    ...projects.map((project) => ({
      url: `${base}/projects/${project.slug}`,
      lastModified: project.updated_at,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    ...papers.map((paper) => ({
      url: `${base}/research/${paper.slug}`,
      lastModified: paper.updated_at,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    ...tags.map(({ tag }) => ({
      url: `${base}/blog/tag/${encodeURIComponent(tag)}`,
      changeFrequency: "weekly" as const,
      priority: 0.4,
    })),
  ];
}
