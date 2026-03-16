import { NextResponse } from "next/server";
import { z } from "zod";

import { env } from "@/lib/env";
import {
  createSessionCookieValue,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE,
} from "@/lib/server/auth";
import { shouldUseSecureCookies } from "@/lib/server/cookies";

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ message: "Please enter both username and password." }, { status: 400 });
  }

  const { username, password } = parsed.data;

  if (username !== env.AUTH_USERNAME || password !== env.AUTH_PASSWORD) {
    return NextResponse.json({ message: "Incorrect username or password." }, { status: 401 });
  }

  const token = await createSessionCookieValue(username);
  const response = NextResponse.json({ success: true });
  const secure = shouldUseSecureCookies(request);

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });

  return response;
}
