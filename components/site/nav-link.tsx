"use client";

import Link from "@/components/site/link";

import { cn } from "@/lib/utils";
import { useShownPathname } from "@/lib/on-the-way";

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
  const pathname = useShownPathname();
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
    </Link>
  );
}
