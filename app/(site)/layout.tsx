import { CommandPalette } from "@/components/site/command-palette";
import { Footer } from "@/components/site/footer";
import { ImageLightbox } from "@/components/site/image-lightbox";
import { Navbar } from "@/components/site/navbar";
import { VisitBeacon } from "@/components/site/visit-beacon";
import { getNavItems } from "@/lib/data/experience";
import { getProfileSettings, getSocialLinks } from "@/lib/data/settings";

export default async function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [profile, socialLinks, nav] = await Promise.all([
    getProfileSettings(),
    getSocialLinks(),
    getNavItems(),
  ]);

  return (
    <>
      <Navbar items={nav} />
      <main className="flex-1">{children}</main>
      <Footer
        name={profile.name}
        socialLinks={socialLinks}
        location={profile.location}
        timezone={profile.timezone}
      />
      {/* Mounted once for the whole site; it loads its index lazily on the
          first open, so this costs nothing on pages nobody searches from. */}
      <CommandPalette sections={nav} email={profile.email ?? undefined} />
      {/* Fullscreen viewer for every <Figure>, Markdown image and project
          banner; one delegated listener, nothing to load until a click. */}
      <ImageLightbox />
      <VisitBeacon />
    </>
  );
}
