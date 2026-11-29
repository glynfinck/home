import {
  ProfileSettingsForm,
  SeoSettingsForm,
  SettingsTabs,
  SocialLinksForm,
} from "@/components/admin/settings-form";
import { adminGetSettings } from "@/lib/data/admin";
import {
  profileSettingsSchema,
  seoSettingsSchema,
  socialLinksSchema,
} from "@/lib/settings";
import { AdminPageHeader } from "@/components/admin/admin-chrome";

export default async function AdminSettingsPage() {
  const settings = await adminGetSettings();

  const profile = profileSettingsSchema.parse(settings.profile ?? {});
  const socialLinks = socialLinksSchema.parse(settings.social_links ?? []);
  const seo = seoSettingsSchema.parse(settings.seo ?? {});

  return (
    <div className="mx-auto max-w-3xl">
      <AdminPageHeader
        command="vim ~/.profile"
        title="Settings"
        description="Everything here goes live without a redeploy."
      />
      <div className="mt-6">
        <SettingsTabs
          about={<ProfileSettingsForm initial={profile} />}
          links={<SocialLinksForm initial={socialLinks} />}
          seo={<SeoSettingsForm initial={seo} />}
        />
      </div>
    </div>
  );
}
