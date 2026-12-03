"use client";

// The one place allowed to call Next's usePathname: see eslint.config.mjs.
// eslint-disable-next-line no-restricted-imports
import { usePathname } from "next/navigation";

import { sitePathname } from "@/lib/nav";

/**
 * `usePathname()`, but `/` on the home page even when Vercel has regenerated
 * it as `/index`. Use this everywhere instead of Next's hook, so the server
 * and the browser agree on the path. See `sitePathname` in `lib/nav.ts`.
 */
export function useSitePathname(): string {
  return sitePathname(usePathname());
}
