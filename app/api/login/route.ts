import { NextResponse } from "next/server";
import { z } from "zod";

import { shouldUseSecureCookies } from "@/lib/server/cookies";
import {
  createSession,
  credentialsMatch,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE,
} from "@/lib/server/session";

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

  if (!credentialsMatch(username, password)) {
    return NextResponse.json({ message: "Incorrect username or password." }, { status: 401 });
  }

  const token = await createSession(username);
  const response = NextResponse.json({ success: true });

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(request),
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });

  return response;
}
