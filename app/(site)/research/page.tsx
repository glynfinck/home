import type { Metadata } from "next";
import { Suspense } from "react";

import { ResearchGridSkeleton } from "@/components/site/loading-shell";
import { PageHeader } from "@/components/site/page-header";
import { ResearchCard } from "@/components/site/research-card";
import { SITE_COMMANDS } from "@/lib/commands";
import { getPublishedPapers } from "@/lib/data/research";

export const metadata: Metadata = {
  title: "Research",
  description:
    "Research write-ups and empirical studies. Every paper is a free PDF.",
};

export default function ResearchPage() {
  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-16">
      <PageHeader
        command={SITE_COMMANDS.research}
        title="Research"
        description="Write-ups and empirical studies. Every paper is a free PDF, no sign-up required."
      />
      {/* Inline rather than a loading.tsx, which would sit above [slug] and
          turn its notFound() into a soft 404. */}
      <Suspense fallback={<ResearchGridSkeleton />}>
        <PaperGrid />
      </Suspense>
    </section>
  );
}

async function PaperGrid() {
  const papers = await getPublishedPapers();

  return (
    <>
      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {papers.map((paper) => (
          <ResearchCard key={paper.id} paper={paper} />
        ))}
      </div>
      {papers.length === 0 ? (
        <p className="mt-10 text-muted-foreground">No papers yet.</p>
      ) : null}
    </>
  );
}
