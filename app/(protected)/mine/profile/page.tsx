import { ProfileForm } from "@/components/forms/profile-form";
import { PageHeader } from "@/components/page-header";
import { getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";
import { getProfile } from "@/lib/server/queries";

export default async function ProfilePage() {
  const lang = await getLanguage();
  const messages = getMessages(lang);
  const profile = await getProfile();

  return (
    <>
      <PageHeader
        title={messages.profile.title}
        description={messages.profile.description}
        backHref="/mine"
        backLabel={messages.meta.back}
      />
      <ProfileForm initialProfile={profile} />
    </>
  );
}
