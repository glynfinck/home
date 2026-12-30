"use client";

import * as React from "react";

import { siteScreen } from "@/components/site/site-screens";
import { NOTICED, arrive, useOnTheWay, useSecondLook } from "@/lib/on-the-way";
import { useSitePathname } from "@/lib/use-site-pathname";

/**
 * The next page's skeleton, over the page that was left, from the tap on a
 * link until something of the next page is there. Most pages were fetched
 * before the tap, and it never shows for those.
 *
 * It lies over the old page instead of taking its place, so nothing under it
 * moves and Back still finds the page scrolled to where it was. The bar at the
 * top and the chat's button stay.
 */
export function PageOnTheWay() {
  const here = useSitePathname();
  const to = useOnTheWay(NOTICED)?.split(/[?#]/)[0];
  useSecondLook();
  React.useEffect(arrive, [here]);

  const screen = to && to !== here ? (to.startsWith("/admin") ? siteScreen("/projects/-") : siteScreen(to)) : null;
  if (!screen) return null;
  return (
    <div data-on-the-way="" className="fixed inset-x-0 top-[57px] bottom-0 z-30 overflow-hidden bg-background">
      {screen}
    </div>
  );
}
