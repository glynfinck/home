import { ADMIN_PAGES } from "@/components/admin/admin-pages";
import { ListPageSkeleton } from "@/components/admin/admin-skeletons";

export default function Loading() {
  return <ListPageSkeleton action="w-26.5" page={ADMIN_PAGES.research} rows={3} />;
}
