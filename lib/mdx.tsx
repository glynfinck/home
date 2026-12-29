import { MDXRemote } from "next-mdx-remote/rsc";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeKatex from "rehype-katex";
import rehypePrettyCode from "rehype-pretty-code";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

import { Callout } from "@/components/site/mdx/callout";
import { Chart } from "@/components/site/mdx/chart";
import { Countdown } from "@/components/site/mdx/countdown";
import { Figure, MdxImage } from "@/components/site/mdx/figure";
import { PaperCard } from "@/components/site/mdx/paper-card";
import { Photos } from "@/components/site/mdx/photos";
import { Pre } from "@/components/site/mdx/pre";
import { Sidenote } from "@/components/site/mdx/sidenote";
import { Table } from "@/components/site/mdx/table";
import { Milestone } from "@/components/site/mdx/milestone";
import { Claim, Records } from "@/components/proto/story";
import { When } from "@/components/site/mdx/when";

/**
 * Admin-authored MDX only. MDX compiles to executable code, so this renderer
 * must never receive user-generated content (comments render as plain text).
 *
 * Anything added here also needs a server-safe stand-in in
 * `components/admin/preview-components.tsx`, or the admin live preview breaks
 * (`renderToStaticMarkup` cannot render client components).
 */

export const mdxComponents = {
  Claim,
  Records,
  Callout,
  Chart,
  Countdown,
  Figure,
  PaperCard,
  Photos,
  Sidenote,
  Table,
  Milestone,
  When,
  // Markdown `![alt](src)` images open fullscreen like <Figure>.
  img: MdxImage,
  // Overriding `pre` adds the filename tab and copy button to every fenced
  // block without touching the rehype-pretty-code output.
  pre: Pre,
};

export const mdxOptions = {
  // next-mdx-remote v6 strips JSX expressions ({...}) by default as a
  // sandbox for untrusted content. This pipeline is admin-only (see above),
  // so restore full MDX semantics — numeric props like width={320} included.
  // blockDangerousJS stays on (blocks eval/process/etc.) as defense in depth.
  blockJS: false,
  mdxOptions: {
    remarkPlugins: [remarkGfm, remarkMath],
    rehypePlugins: [
      rehypeSlug,
      [rehypeAutolinkHeadings, { behavior: "wrap" }],
      [
        rehypePrettyCode,
        {
          theme: { dark: "github-dark-default", light: "github-light-default" },
          keepBackground: false,
          defaultLang: "text",
        },
      ],
      rehypeKatex,
    ],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any,
};

export function Mdx({ source }: { source: string }) {
  return (
    <div className="prose-article">
      <MDXRemote
        source={source}
        components={mdxComponents}
        options={mdxOptions}
      />
    </div>
  );
}

/** A link inside one-line MDX: brand colour, underline on hover, like prose. */
function InlineLink(props: React.ComponentProps<"a">) {
  const external = /^https?:\/\//.test(props.href ?? "");
  return (
    <a
      {...props}
      className="text-brand underline-offset-4 hover:underline"
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
    />
  );
}

/**
 * One line of admin-authored MDX (an About timeline entry): links, emphasis
 * and inline code, with no paragraph wrapper or article typography, so it
 * sits inside the surrounding text style.
 */
export function InlineMdx({ source }: { source: string }) {
  return (
    <MDXRemote
      source={source}
      components={{
        ...mdxComponents,
        p: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
        a: InlineLink,
      }}
      options={mdxOptions}
    />
  );
}
