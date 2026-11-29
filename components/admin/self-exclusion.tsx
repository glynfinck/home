"use client";

import * as React from "react";

/** Marks this browser as the owner's, so its visits to the site aren't counted. */
export function SelfExclusion() {
  React.useEffect(() => {
    document.cookie = "gf_self=1; path=/; max-age=31536000; samesite=lax";
  }, []);
  return null;
}
