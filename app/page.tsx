import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/server/auth";

export default async function HomePage() {
  const session = await getSessionFromCookies();

  redirect(session ? "/calendar" : "/login");
}
