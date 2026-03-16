import { cookies } from "next/headers";

import { LANGUAGE_COOKIE_NAME, parseLanguage, type Language } from "@/lib/i18n";

export async function getLanguage(): Promise<Language> {
  const cookieStore = await cookies();

  return parseLanguage(cookieStore.get(LANGUAGE_COOKIE_NAME)?.value);
}
