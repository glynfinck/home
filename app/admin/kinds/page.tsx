import { KindManager } from "@/components/admin/kind-manager";
import { adminListTagKinds, adminStackTagCounts } from "@/lib/data/admin";

export default async function AdminKindsPage() {
  const [kinds, usage] = await Promise.all([adminListTagKinds(), adminStackTagCounts()]);

  return (
    <div className="mx-auto max-w-4xl">
      <KindManager kinds={kinds} usage={usage} />
    </div>
  );
}
