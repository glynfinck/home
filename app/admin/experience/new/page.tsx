import { ExperienceEditor } from "@/components/admin/experience-editor";
import {
  adminExperiencePages,
  adminListExperience,
  adminListExperienceKinds,
  adminTagOptions,
} from "@/lib/data/admin";
import { getTagIconMap } from "@/lib/data/tag-kinds";
import { NEW_RECORD } from "@/lib/experience";

export default async function NewExperiencePage() {
  const [records, kinds, pages, tagOptions, topicOptions, tagIcons] = await Promise.all([
    adminListExperience(),
    adminListExperienceKinds(),
    adminExperiencePages(),
    adminTagOptions("stack"),
    adminTagOptions("topics"),
    getTagIconMap(),
  ]);

  return (
    <ExperienceEditor
      initial={{
        ...NEW_RECORD,
        title: "",
        slug: "",
        summary: "",
        kind: kinds.find((k) => !k.career)?.slug ?? "",
        date: String(new Date().getFullYear()),
      }}
      records={records}
      kinds={kinds}
      pages={pages}
      tagOptions={tagOptions}
      topicOptions={topicOptions}
      tagIcons={tagIcons}
    />
  );
}
