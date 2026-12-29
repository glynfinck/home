import { ExperienceKinds } from "@/components/admin/experience-kinds";
import { adminListExperienceKinds } from "@/lib/data/admin";

export default async function ExperienceKindsPage() {
  return <ExperienceKinds kinds={await adminListExperienceKinds()} />;
}
