import type { Metadata } from "next";
import { Suspense } from "react";

import { Branches, BranchesSkeleton } from "@/components/site/experience/branches";
import { PageHeader } from "@/components/site/page-header";
import { SITE_COMMANDS } from "@/lib/commands";
import { getPublishedExperience } from "@/lib/data/experience";
import { getTagIconMap } from "@/lib/data/tag-kinds";

export const metadata: Metadata = {
  title: "Experience",
  description: "What I've worked on, and how much of it you can check for yourself.",
};

export default function ExperiencePage() {
  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-16">
      <PageHeader
        command={SITE_COMMANDS.experience}
        title="Experience"
        description="What I've worked on, and how much of it you can check for yourself."
      />
      <Suspense fallback={<BranchesSkeleton />}>
        <Records />
      </Suspense>
    </section>
  );
}

async function Records() {
  const [{ rows, branches }, tagIcons] = await Promise.all([getPublishedExperience(), getTagIconMap()]);

  return rows.length > 0 ? (
    <Branches rows={rows} branches={branches} tagIcons={tagIcons} />
  ) : (
    <p className="mt-10 text-muted-foreground">Nothing here yet.</p>
  );
}
