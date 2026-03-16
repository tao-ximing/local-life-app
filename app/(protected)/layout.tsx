import { redirect } from "next/navigation";

import { BottomNav } from "@/components/bottom-nav";
import { MobileShell } from "@/components/mobile-shell";
import { getSessionFromCookies } from "@/lib/server/auth";

export default async function ProtectedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getSessionFromCookies();

  if (!session) {
    redirect("/login");
  }

  return (
    <MobileShell>
      <main className="flex flex-1 flex-col gap-4">{children}</main>
      <BottomNav />
    </MobileShell>
  );
}
