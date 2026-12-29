import * as React from "react";
import { NextResponse } from "next/server";
import { compileMDX } from "next-mdx-remote/rsc";

import {
  CalloutPreview,
  ChartPreview,
  CountdownPreview,
  MilestonePreview,
  PaperCardPreview,
  SidenotePreview,
  TablePreview,
} from "@/components/admin/preview-components";
import { Figure, MdxImage } from "@/components/site/mdx/figure";
import { Photos } from "@/components/site/mdx/photos";
import { When } from "@/components/site/mdx/when";
import { requirePermission } from "@/lib/actions/guard";
import { mdxOptions } from "@/lib/mdx";
import { rehypeMarkBlockLines, rehypeRecordBlockLines } from "@/lib/mdx-block-lines";

/*
 * Each top-level block carries the source line it starts on (`data-line`),
 * so the editor can show which block an edit is about to change. Embeds get
 * the line as a prop; `withBlockLine` puts it on the element they draw.
 */
const previewOptions = {
  ...mdxOptions,
  mdxOptions: {
    ...mdxOptions.mdxOptions,
    rehypePlugins: [
      rehypeRecordBlockLines,
      ...mdxOptions.mdxOptions.rehypePlugins,
      rehypeMarkBlockLines,
    ],
  },
};

function withBlockLine<P extends object>(Component: (props: P) => React.ReactNode) {
  return function WithBlockLine({ "data-line": line, ...props }: P & { "data-line"?: string }) {
    const element = Component(props as P);
    return line && React.isValidElement(element)
      ? React.cloneElement(element as React.ReactElement<{ "data-line"?: string }>, { "data-line": line })
      : element;
  };
}

/**
 * Draft MDX preview for the admin editors. Compiles with the same
 * remark/rehype pipeline as the public pages and returns static HTML the
 * editor injects into a `.prose-article` container. Admin-authored MDX
 * only — same trust model as lib/mdx.tsx.
 */
export async function POST(request: Request) {
  try {
    await requirePermission("admin:read");
  } catch {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as { source?: unknown };
  if (typeof body.source !== "string") {
    return NextResponse.json({ error: "source required" }, { status: 400 });
  }

  try {
    // Preview-safe components only: renderToStaticMarkup cannot invoke
    // client components, which rules out anything importing lucide-react
    const { content } = await compileMDX({
      source: body.source,
      components: {
        Callout: withBlockLine(CalloutPreview),
        Chart: withBlockLine(ChartPreview),
        Figure: withBlockLine(Figure),
        Photos: withBlockLine(Photos),
        PaperCard: withBlockLine(PaperCardPreview),
        Sidenote: SidenotePreview,
        Table: withBlockLine(TablePreview),
        Countdown: CountdownPreview,
        Milestone: withBlockLine(MilestonePreview),
        When: withBlockLine(When),
        img: MdxImage,
      },
      options: previewOptions,
    });
    // Dynamic import: react-dom/server is aliased away in the RSC graph
    const { renderToStaticMarkup } = await import("react-dom/server");
    return NextResponse.json({ html: renderToStaticMarkup(content) });
  } catch (error) {
    // Compile errors are expected while typing — surface them in the pane
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid MDX" },
      { status: 422 },
    );
  }
}
