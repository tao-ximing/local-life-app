import { NextResponse, type NextRequest } from "next/server";

import { getSession, SESSION_COOKIE_NAME } from "@/lib/server/session";

// The only routes reachable without a session. Everything else, including every
// /api route regardless of its path or file extension, requires a valid session.
// The manifest and icons hold no personal data; iOS may fetch them without the
// session cookie when the app is added to the home screen.
const PUBLIC_PATHS = new Set([
  "/login",
  "/api/login",
  "/favicon.ico",
  "/manifest.webmanifest",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
]);

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  if (PUBLIC_PATHS.has(pathname)) {
    // Only /login looks at the session (to skip the form when already signed
    // in), and a database problem must not make the login page itself fail.
    if (pathname === "/login" && token) {
      const session = await getSession(token).catch(() => null);

      if (session) {
        return NextResponse.redirect(new URL("/today", request.url));
      }
    }

    return NextResponse.next();
  }

  let session;

  try {
    session = await getSession(token);
  } catch (error) {
    console.error("Session lookup failed:", error);

    return pathname.startsWith("/api/")
      ? NextResponse.json({ message: "Service temporarily unavailable." }, { status: 503 })
      : new NextResponse("Sprout Life is temporarily unavailable (database). Please try again shortly.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "10" },
        });
  }

  if (session) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", `${pathname}${search}`);

  const response = NextResponse.redirect(loginUrl);

  if (token) {
    response.cookies.delete(SESSION_COOKIE_NAME);
  }

  return response;
}

export const config = {
  // Only Next.js build assets are skipped. Do not add extension-based exclusions:
  // they would also exempt API paths such as /api/x/foo.png from authentication.
  matcher: ["/((?!_next/static|_next/image).*)"],
};
