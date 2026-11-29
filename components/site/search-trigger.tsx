"use client";

import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Ask the palette to open. Decoupled so any surface can trigger it. */
export function openCommandPalette() {
  window.dispatchEvent(new Event("open-command-palette"));
}

/**
 * Visible entry point for the command palette.
 *
 * A ⌘K-only palette is invisible to anyone who doesn't already know the
 * convention, which is most visitors. This is the affordance that makes the
 * feature discoverable, and on touch it is the only way in.
 */
export function SearchTrigger({
  className,
  variant = "compact",
  onActivate,
}: {
  className?: string;
  /** `compact` is the navbar pill; `full` is the wide row in the mobile nav. */
  variant?: "compact" | "full";
  /**
   * Runs before the palette opens. The mobile nav uses it to close its sheet
   * first, so two focus traps are never mounted at once.
   */
  onActivate?: () => void;
}) {
  function activate() {
    onActivate?.();
    openCommandPalette();
  }

  if (variant === "full") {
    return (
      <button
        type="button"
        onClick={activate}
        className={cn(
          "flex w-full items-center gap-3 rounded-lg border border-border/60 bg-card/40 px-4 py-3 text-left text-muted-foreground transition-colors duration-150 hover:text-foreground",
          className,
        )}
      >
        <Search className="size-4 shrink-0" />
        <span className="font-mono text-sm">Search</span>
      </button>
    );
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={activate}
      aria-label="Search"
      aria-keyshortcuts="Meta+K Control+K"
      className={cn("gap-2 text-muted-foreground", className)}
    >
      <Search className="size-4" />
      {/* Both labels are in the server HTML and CSS shows one. The platform
          is set on <html> by a script that runs before first paint (see
          lib/platform.ts), so the pill is its final width from the start.
          Filling the label in after hydration made the pill grow on every
          load and pushed the nav links beside it sideways. */}
      <kbd className="hidden rounded border border-border/60 px-1.5 py-0.5 font-mono text-[10px] lg:inline">
        <span className="platform-mac:hidden">Ctrl K</span>
        <span className="hidden platform-mac:inline">⌘K</span>
      </kbd>
    </Button>
  );
}
