import { NextResponse, type NextRequest } from "next/server";

import { shouldUseSecureCookies } from "@/lib/server/cookies";
import { revokeSession, SESSION_COOKIE_NAME } from "@/lib/server/session";

export async function POST(request: NextRequest) {
  await revokeSession(request.cookies.get(SESSION_COOKIE_NAME)?.value);

  const response = NextResponse.json({ success: true });

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(request),
    path: "/",
    maxAge: 0,
  });

  return response;
}
