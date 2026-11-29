import { AboutSkeleton } from "@/components/site/loading-shell";

/**
 * About has no slug beneath it, so it can have a route-level loading file
 * without the soft-404 problem described in components/site/loading-shell.
 */
export default function AboutLoading() {
  return <AboutSkeleton />;
}
