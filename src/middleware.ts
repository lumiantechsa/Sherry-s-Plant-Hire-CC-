import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "sph_session";
const PUBLIC_PATHS = ["/login", "/forgot-password", "/api/health", "/api/files"];

/**
 * Lightweight gate: sends visitors without a session cookie to the sign-in page.
 * The session itself is verified on the server for every page, action and API call.
 */
export function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
  if (isPublic || request.cookies.get(SESSION_COOKIE)?.value) return NextResponse.next();
  if (path.startsWith("/api/")) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = path && path !== "/" ? `?next=${encodeURIComponent(path)}` : "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)"],
};
