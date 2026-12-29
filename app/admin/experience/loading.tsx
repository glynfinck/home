import { ADMIN_PAGES } from "@/components/admin/admin-pages";
import { ListPageSkeleton } from "@/components/admin/admin-skeletons";

export default function Loading() {
  return (
    <ListPageSkeleton action="w-42" page={ADMIN_PAGES.experience} rows={8} lead="dot" hint={false} />
  );
}
