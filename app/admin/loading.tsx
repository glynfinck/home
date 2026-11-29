import { OverviewSkeleton } from "@/components/admin/admin-skeletons";

/**
 * The overview's loading state. Every admin route has its own loading file,
 * shaped like that route and opening with its own `#` command (see
 * components/admin/admin-skeletons). One shared shell is not enough: a
 * loading file only shows when its own segment changes, so a single one here
 * never showed for /admin/posts → /admin/posts/[id], and that click sat on
 * the old page until the editor had rendered.
 *
 * Route-level loading files are kept out of the public trees because opening
 * the stream commits HTTP 200, so an `[id]` editor answers a deleted record
 * with a 200 carrying the not-found page rather than a 404 (see
 * components/site/loading-shell). That is accepted here because admin is
 * `robots: noindex`, reachable only by an authenticated admin, and has no
 * consumer of the status code: nothing crawls it and nothing branches on it.
 */
export default function AdminLoading() {
  return <OverviewSkeleton />;
}
