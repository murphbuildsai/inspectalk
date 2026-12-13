import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { USE_CASE_PATHS } from "@/lib/use-cases";
import { isAnalyticsPath } from "@/lib/analytics-paths";
import { INFO_PAGE_PATHS } from "@/lib/site-pages";

/**
 * Next 16 proxy (formerly middleware): refreshes the Supabase auth session cookie on
 * every page request and sends signed-out visitors to /login, except the public landing page ("/" and /welcome), the use-case pages (D-084), the free downloads in public/downloads (D-086), the FAQ, About and Contact pages (D-088) and the other public pages. API routes do their own
 * auth checks and return JSON errors. No-op in local mode (Supabase not configured).
 * Vercel Web Analytics requests (D-087) pass straight through, before any Supabase call.
 */
export async function proxy(request: NextRequest) {
  if (isAnalyticsPath(request.nextUrl.pathname)) return NextResponse.next();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const isPublic =
    path === "/privacy" || path === "/terms" || path === "/pricing" ||
    path === "/" || path === "/welcome" || USE_CASE_PATHS.includes(path) || INFO_PAGE_PATHS.includes(path) || path.startsWith("/login") || path.startsWith("/auth/") || path.startsWith("/api/") || path.startsWith("/landing/") || path.startsWith("/downloads/") ||
    // Crawlers are never signed in: robots, sitemap and icons must not bounce to /login.
    path === "/robots.txt" || path === "/sitemap.xml" || path === "/llms.txt" || path.startsWith("/icon") || path.startsWith("/opengraph-image");

  if (!data.user && !isPublic) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = "";
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|_vercel/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
