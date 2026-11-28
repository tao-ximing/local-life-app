import { cookies } from "next/headers";

import { getSession, SESSION_COOKIE_NAME } from "@/lib/server/session";

export { SESSION_COOKIE_NAME, SESSION_MAX_AGE } from "@/lib/server/session";

export async function getSessionFromCookies() {
  const store = await cookies();
  return getSession(store.get(SESSION_COOKIE_NAME)?.value);
}
