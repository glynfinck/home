import type { Metadata } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { RouteProgress } from "@/components/site/route-progress";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { getSeoSettings } from "@/lib/data/settings";
import { PLATFORM_SCRIPT } from "@/lib/platform";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// The serif for writing: post and paper titles and the headings inside an
// article. Everything else on the site stays in Geist. A variable font with an
// optical-size axis, so a 44px title and a 20px heading each get the cut drawn
// for their size from one file.
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});

// Data-driven site metadata — editable from /admin/settings, no redeploy.
export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeoSettings();

  return {
    metadataBase: new URL(
      process.env.NEXT_PUBLIC_SITE_URL ?? seo.url ?? "http://localhost:3000",
    ),
    title: {
      default: seo.default_title,
      template: seo.title_template,
    },
    description: seo.description,
    openGraph: {
      siteName: seo.default_title,
      type: "website",
      url: "/",
    },
    alternates: {
      types: { "application/rss+xml": "/rss.xml" },
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${newsreader.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        {/* Before anything paints, so the search pill's ⌘K / Ctrl K hint
            renders at its final width. */}
        <script dangerouslySetInnerHTML={{ __html: PLATFORM_SCRIPT }} />
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          {/* Above the site and admin trees both, so every navigation in the
              app reports through the same indicator. */}
          <RouteProgress />
          {children}
          <Toaster />
          {/* Vercel Web Analytics: pageviews, referrers, countries and
              devices. Cookieless and no fingerprinting, so it needs no
              consent banner. Inert outside Vercel, so local dev is unaffected. */}
          <Analytics />
        </ThemeProvider>
      </body>
    </html>
  );
}
