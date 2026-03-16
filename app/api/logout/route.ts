import { NextResponse } from "next/server";

import { SESSION_COOKIE_NAME } from "@/lib/server/auth";
import { shouldUseSecureCookies } from "@/lib/server/cookies";

export async function POST(request: Request) {
  const response = NextResponse.json({ success: true });
  const secure = shouldUseSecureCookies(request);

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
  });

  return response;
}
