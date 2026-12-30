"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";

import { adminScreen } from "@/components/admin/admin-screens";
import { siteScreen } from "@/components/site/site-screens";
import { NOTICED, arrive, useOnTheWay, useSecondLook } from "@/lib/on-the-way";
import { useSitePathname } from "@/lib/use-site-pathname";

/**
 * The site's `PageOnTheWay`, for the admin. It fills the part under the bar,
 * and goes by what is after the `?` too: Analytics changes that.
 */
export function AdminPageOnTheWay() {
  const here = useSitePathname();
  const params = useSearchParams();
  const to = useOnTheWay(NOTICED)?.split(/[?#]/)[0];
  useSecondLook();
  React.useEffect(arrive, [here, params]);

  if (!to || to === here) return null;
  const site = !to.startsWith("/admin");
  const screen = site ? siteScreen(to) : adminScreen(to);
  if (!screen) return null;
  return (
    <div data-on-the-way="" className="absolute inset-0 z-20 overflow-hidden bg-background">
      {site ? screen : <div className="mx-auto w-full max-w-5xl px-6 py-10 sm:py-12">{screen}</div>}
    </div>
  );
}
