"use client";

import Link from "next/link";

import { LinkPending } from "@/components/site/route-progress";
import { cn } from "@/lib/utils";
import { useSitePathname } from "@/lib/use-site-pathname";

export function NavLink({
  href,
  children,
  className,
  onNavigate,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
  onNavigate?: () => void;
}) {
  const pathname = useSitePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={cn(
        "text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground",
        active && "text-foreground",
        className,
      )}
    >
      {children}
      <LinkPending />
    </Link>
  );
}
