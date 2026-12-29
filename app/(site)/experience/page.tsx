import type { Metadata } from "next";

import { Branches, BranchesSkeleton } from "@/components/proto/branches";
import { PageHeader } from "@/components/site/page-header";

export const metadata: Metadata = { title: "Experience" };

export default async function ExperiencePage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string; data?: string; state?: string }>;
}) {
  const { open, data, state } = await searchParams;
  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-16">
      <PageHeader
        command="git log --graph"
        title="Experience"
        description="What I've worked on, and how much of it you can check for yourself."
      />
      {/* ?state=loading and ?data=examples are for looking at the prototype. */}
      {state === "loading" ? <BranchesSkeleton /> : <Branches open={open} examples={data === "examples"} />}
    </section>
  );
}
