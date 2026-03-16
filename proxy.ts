import { NextResponse, type NextRequest } from "next/server";

import { env } from "@/lib/env";
import { verifySessionToken } from "@/lib/server/session";

const SESSION_COOKIE_NAME = "sprout.sid";
const PUBLIC_PATHS = ["/login", "/api/login", "/favicon.ico"];

function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

function isStaticAsset(pathname: string) {
  return pathname.startsWith("/_next") || pathname.startsWith("/public");
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isStaticAsset(pathname) || isPublicPath(pathname)) {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

    if (pathname === "/login" && token) {
      const session = await verifySessionToken(token, env.SESSION_SECRET);

      if (session) {
        return NextResponse.redirect(new URL("/calendar", request.url));
      }
    }

    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token, env.SESSION_SECRET) : null;

  if (session) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api")) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", pathname);

  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
