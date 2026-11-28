import { LoginForm } from "@/components/forms/login-form";
import { getMessages } from "@/lib/i18n";
import { safeNextPath } from "@/lib/utils";
import { getLanguage } from "@/lib/server/i18n";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Already-signed-in visitors are redirected to /calendar by proxy.ts.
  const lang = await getLanguage();
  const messages = getMessages(lang);

  const resolvedSearchParams = await searchParams;
  const nextPath = safeNextPath(
    typeof resolvedSearchParams.next === "string" ? resolvedSearchParams.next : undefined,
  );

  return (
    <main
      className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col px-6"
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "calc(24px + env(safe-area-inset-bottom))" }}
    >
      <div className="flex flex-1 flex-col justify-center py-12">
        <p className="font-numeral text-[56px] leading-none">Sprout</p>
        <h1 className="mt-6 font-serif text-[26px] font-bold leading-snug">{messages.login.title}</h1>
        <p className="mt-2 text-sm leading-6 text-ink-2">{messages.login.description}</p>
        <div className="mt-10">
          <LoginForm nextPath={nextPath} />
        </div>
      </div>
      <p className="text-center text-xs text-ink-3">{messages.login.secure}</p>
    </main>
  );
}
