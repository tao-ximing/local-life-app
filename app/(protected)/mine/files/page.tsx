import { FilesManager } from "@/components/files-manager";
import { PageHeader } from "@/components/page-header";
import { getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";
import { listUploadedFiles } from "@/lib/server/queries";

export default async function FilesPage() {
  const lang = await getLanguage();
  const messages = getMessages(lang);
  const files = await listUploadedFiles();

  return (
    <>
      <PageHeader
        title={messages.files.title}
        description={messages.files.description}
        backHref="/mine"
        backLabel={messages.meta.back}
      />
      <FilesManager initialFiles={files} />
    </>
  );
}
