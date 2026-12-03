import { ADMIN_PAGES } from "@/components/admin/admin-pages";
import { ListPageSkeleton } from "@/components/admin/admin-skeletons";

export default function Loading() {
  return <ListPageSkeleton action="w-28.5" page={ADMIN_PAGES.projects} rows={5} lead hint={false} />;
}
