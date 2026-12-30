"use client";

import * as React from "react";
// The one place allowed to use Next's own: see eslint.config.mjs.
// eslint-disable-next-line no-restricted-imports
import NextLink from "next/link";

import { setOff } from "@/lib/on-the-way";

/**
 * Next's `Link`, which also says where it is going, so the skeleton of the
 * next page can show from the tap (lib/on-the-way.ts). Use it for every link
 * inside the site.
 */
export default function Link({ onNavigate, ...props }: Omit<React.ComponentProps<typeof NextLink>, "href"> & { href: string }) {
  return (
    <NextLink
      {...props}
      onNavigate={(event) => {
        if (!setOff(props.href)) event.preventDefault();
        onNavigate?.(event);
      }}
    />
  );
}
