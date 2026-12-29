import { notFound } from "next/navigation";

import { ExperienceEditor } from "@/components/admin/experience-editor";
import {
  adminExperiencePages,
  adminListExperience,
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
  const [records, kinds, pages, tagOptions, topicOptions, tagIcons] = await Promise.all([
    adminListExperience(),
    adminListExperienceKinds(),
    adminExperiencePages(),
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
      kinds={kinds}
      pages={pages}
      tagOptions={tagOptions}
      topicOptions={topicOptions}
      tagIcons={tagIcons}
    />
  );
}
