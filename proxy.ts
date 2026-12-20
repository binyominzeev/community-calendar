import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (
    (req.method === "GET" || req.method === "HEAD") &&
    (path === "/" || path === "/public" || path === "/api/public/layers" || path === "/api/public/calendar")
  ) return NextResponse.next();

  const token = await getToken({
    req,
    secret:
      process.env.NEXTAUTH_SECRET ??
      (process.env.NODE_ENV === "production" ? undefined : "dev-secret-change-in-production"),
  });
  if (token) return NextResponse.next();

  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/login", req.url);
  loginUrl.searchParams.set("callbackUrl", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!api/auth|login|_next/static|_next/image|favicon\\.ico$|manifest\\.webmanifest$|icons/).*)"],
};
