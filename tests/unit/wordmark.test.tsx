import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// What the server sees when Vercel regenerates the prerendered home page
// (vercel/next.js#95648): the root renders as `/index`.
const pathname = vi.hoisted(() => ({ current: "/index" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

import { Wordmark } from "@/components/site/wordmark";

/** The address as text, tags stripped: `glyn.dev/blog`. */
function address(): string {
  return renderToStaticMarkup(<Wordmark />).replace(/<[^>]+>/g, "");
}

describe("Wordmark address", () => {
  it("reads glyn.dev on the home page, even when rendered as /index", () => {
    pathname.current = "/index";
    expect(address()).toBe("glyn.dev");
    pathname.current = "/";
    expect(address()).toBe("glyn.dev");
  });

  it("still shows the path on every other page", () => {
    pathname.current = "/blog/index";
    expect(address()).toBe("glyn.dev/blog/index");
  });
});
