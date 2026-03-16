import { Leaf, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/forms/login-form";
import { MobileShell } from "@/components/mobile-shell";
import { getMessages } from "@/lib/i18n";
import { getSessionFromCookies } from "@/lib/server/auth";
import { getLanguage } from "@/lib/server/i18n";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSessionFromCookies();
  const lang = await getLanguage();
  const messages = getMessages(lang);

  if (session) {
    redirect("/calendar");
  }

  const resolvedSearchParams = await searchParams;
  const nextPath =
    typeof resolvedSearchParams.next === "string" ? resolvedSearchParams.next : undefined;

  return (
    <MobileShell>
      <div className="flex flex-1 flex-col justify-center">
        <div className="app-card rounded-[34px] px-6 py-8">
          <div className="flex h-16 w-16 items-center justify-center rounded-[22px] bg-[var(--app-primary)]/16 text-[var(--app-primary-deep)]">
            <Leaf className="h-8 w-8" />
          </div>
          <div className="mt-6">
            <p className="text-xs font-medium uppercase tracking-[0.24em] text-[var(--app-muted)]">
              {messages.login.appName}
            </p>
            <h1 className="page-title mt-3 text-5xl font-semibold text-[var(--app-text)]">
              {messages.login.title}
            </h1>
            <p className="mt-3 text-sm leading-7 text-[var(--app-muted)]">
              {messages.login.description}
            </p>
          </div>

          <div className="mt-8">
            <LoginForm nextPath={nextPath} />
          </div>

          <div className="mt-6 flex items-center gap-2 rounded-2xl bg-[var(--app-primary)]/10 px-4 py-3 text-xs text-[var(--app-primary-deep)]">
            <ShieldCheck className="h-4 w-4" />
            {messages.login.secure}
          </div>
        </div>
      </div>
    </MobileShell>
  );
}
