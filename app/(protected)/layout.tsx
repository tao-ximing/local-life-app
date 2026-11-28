import { redirect } from "next/navigation";

import { AppFrame } from "@/components/bottom-nav";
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

  return <AppFrame>{children}</AppFrame>;
}
