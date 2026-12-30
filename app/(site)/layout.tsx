import { Chat } from "@/components/site/chat/chat";
import { CommandPalette } from "@/components/site/command-palette";
import { Footer } from "@/components/site/footer";
import { ImageLightbox } from "@/components/site/image-lightbox";
import { Navbar } from "@/components/site/navbar";
import { PageOnTheWay } from "@/components/site/page-on-the-way";
import { VisitBeacon } from "@/components/site/visit-beacon";
import { getNavItems } from "@/lib/data/experience";
import { getChatSettings, getProfileSettings, getSocialLinks } from "@/lib/data/settings";
import { CHAT_MODELS } from "@/lib/settings";

export default async function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [profile, socialLinks, nav, chat] = await Promise.all([
    getProfileSettings(),
    getSocialLinks(),
    getNavItems(),
    getChatSettings(),
  ]);

  return (
    <>
      <Navbar items={nav} />
      <main className="flex-1">{children}</main>
      <PageOnTheWay />
      {chat.open === "off" ? null : (
        <Chat
          open={chat.open}
          model={CHAT_MODELS[chat.model].name}
          maxLength={chat.question_length}
          protect={Boolean(process.env.VERCEL)}
        />
      )}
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
