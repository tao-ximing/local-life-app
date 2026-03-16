import type { NextRequest } from "next/server";
import { cookies } from "next/headers";

import { env } from "@/lib/env";
import { createSessionToken, verifySessionToken } from "@/lib/server/session";

export const SESSION_COOKIE_NAME = "sprout.sid";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 14;

export async function createSessionCookieValue(username: string) {
  return createSessionToken(username, env.SESSION_SECRET, SESSION_MAX_AGE);
}

export async function getSessionFromCookies() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  return verifySessionToken(token, env.SESSION_SECRET);
}

export async function getSessionFromRequest(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  return verifySessionToken(token, env.SESSION_SECRET);
}
