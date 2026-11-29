"use client";

import * as React from "react";
import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { refreshSite } from "@/lib/actions/admin";

/**
 * Clears every cached read and rendered page on the public site, so an edit
 * made anywhere (Studio, a script, a missed save) shows on the next visit.
 * Icon-only on a phone, beside the menu button; labelled from `sm` up.
 */
export function RefreshSiteButton() {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  const onClick = () =>
    startTransition(async () => {
      const result = await refreshSite();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Site refreshed — every page shows the latest content");
      router.refresh();
    });

  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      disabled={pending}
      aria-label="Refresh site"
      title="Clear the site's cache so every page shows the latest content"
      className="size-9 shrink-0 bg-card px-0 sm:h-8 sm:w-auto sm:px-2.5"
    >
      {pending ? <Spinner /> : <RefreshCw />}
      <span className="hidden sm:inline">{pending ? "Refreshing…" : "Refresh site"}</span>
    </Button>
  );
}
