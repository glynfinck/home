import { SettingsEditor } from "@/components/admin/settings-form";
import {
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
  const [settings, papers, charts] = await Promise.all([
    adminGetSettings(),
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
      papers={papers.map((p) => ({ slug: p.slug, title: p.title }))}
      charts={charts.map((c) => ({ slug: c.slug, title: c.title }))}
    />
  );
}
