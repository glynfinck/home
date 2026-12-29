import { NotFoundContent } from "@/components/site/not-found-content";
import { getNavItems } from "@/lib/data/experience";

export default async function NotFound() {
  return <NotFoundContent sections={await getNavItems()} />;
}
