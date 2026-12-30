import { SettingsEditor } from "@/components/admin/settings-form";
import {
  adminGetGitHub,
  adminGetSettings,
  adminListCharts,
  adminListPapers,
} from "@/lib/data/admin";
import {
  profileSettingsSchema,
  readChatSettings,
  seoSettingsSchema,
  socialLinksSchema,
} from "@/lib/settings";

export default async function AdminSettingsPage() {
  const [settings, github, papers, charts] = await Promise.all([
    adminGetSettings(),
    adminGetGitHub(),
    adminListPapers(),
    adminListCharts(),
  ]);

  return (
    <SettingsEditor
      initial={{
        profile: profileSettingsSchema.parse(settings.profile ?? {}),
        social_links: socialLinksSchema.parse(settings.social_links ?? []),
        seo: seoSettingsSchema.parse(settings.seo ?? {}),
        chat: readChatSettings(settings.chat),
      }}
      github={github}
      papers={papers.map((p) => ({ slug: p.slug, title: p.title }))}
      charts={charts.map((c) => ({ slug: c.slug, title: c.title }))}
    />
  );
}
