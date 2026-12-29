import { notFound } from "next/navigation";

import { ExperienceEditor } from "@/components/admin/experience-editor";
import {
  adminBrokenLinks,
  adminExperiencePages,
  adminListExperience,
  adminListExperienceBranches,
  adminListExperienceKinds,
  adminTagOptions,
} from "@/lib/data/admin";
import { getTagIconMap } from "@/lib/data/tag-kinds";
import { experienceFields } from "@/lib/experience";

export default async function EditExperiencePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [records, branches, kinds, pages, broken, tagOptions, topicOptions, tagIcons] = await Promise.all([
    adminListExperience(),
    adminListExperienceBranches(),
    adminListExperienceKinds(),
    adminExperiencePages(),
    adminBrokenLinks(),
    adminTagOptions("stack"),
    adminTagOptions("topics"),
    getTagIconMap(),
  ]);
  const record = records.find((r) => r.id === id);
  if (!record) notFound();

  return (
    <ExperienceEditor
      initial={{ id, ...experienceFields(record) }}
      records={records}
      branches={branches}
      kinds={kinds}
      pages={pages}
      broken={broken}
      tagOptions={tagOptions}
      topicOptions={topicOptions}
      tagIcons={tagIcons}
    />
  );
}
