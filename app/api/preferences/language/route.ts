import { NextResponse } from "next/server";
import { z } from "zod";

import { LANGUAGE_COOKIE_NAME, parseLanguage } from "@/lib/i18n";
import { shouldUseSecureCookies } from "@/lib/server/cookies";

const languageSchema = z.object({
  lang: z.enum(["zh", "en"]),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = languageSchema.safeParse(body);
  const language = parseLanguage(parsed.success ? parsed.data.lang : null);
  const response = NextResponse.json({ success: true, lang: language });
  const secure = shouldUseSecureCookies(request);

  response.cookies.set({
    name: LANGUAGE_COOKIE_NAME,
    value: language,
    httpOnly: false,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  return response;
}
