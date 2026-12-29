import { ExperienceGraphEditor } from "@/components/admin/experience-graph-editor";
import {
  adminListExperience,
  adminListExperienceBranches,
  adminListExperienceKinds,
} from "@/lib/data/admin";

export default async function ExperienceGraphPage() {
  const [records, branches, kinds] = await Promise.all([
    adminListExperience(),
    adminListExperienceBranches(),
    adminListExperienceKinds(),
  ]);
  return (
    <ExperienceGraphEditor
      records={records.map(
        ({ id, slug, title, kind, date, organisation, parent_id, branch_id, status }) => ({
          id, slug, title, kind, date, organisation, parent_id, branch_id, status,
        }),
      )}
      branches={branches}
      kinds={kinds.map(({ slug, name, career }) => ({ slug, name, career }))}
    />
  );
}
