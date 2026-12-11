import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { normalizeReferralCode } from "@/lib/domain/referral";
import { langPathPattern } from "@/lib/i18n/langs";

export async function proxy(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0]?.toLowerCase();
  if (host === "kbushub.com") {
    const url = request.nextUrl.clone();
    url.protocol = "https:";
    url.hostname = "www.kbushub.com";
    url.port = "";
    return NextResponse.redirect(url, 301);
  }

  const { pathname, searchParams } = request.nextUrl;
  if (pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/ko";
    return NextResponse.redirect(url);
  }

  const requestHeaders = new Headers(request.headers);
  const lang = pathname.match(new RegExp(`^/(${langPathPattern})(/|$)`))?.[1] ?? "ko";
  requestHeaders.set("x-kb-lang", lang);
  const headerRef = normalizeReferralCode(searchParams.get("ref"));
  if (headerRef) requestHeaders.set("x-kb-ref", headerRef);
  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const explicit = process.env.DATA_SOURCE?.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (supabaseUrl && supabaseAnon && explicit !== "demo") {
    try {
      const supabase = createServerClient(supabaseUrl, supabaseAnon, {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
            response = NextResponse.next({ request: { headers: requestHeaders } });
            for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
          },
        },
      });
      // Cookie refresh only — avoid auth-server round-trip on every navigation.
      // Pages that need verified identity still call getUser() via getSession().
      await supabase.auth.getSession();
    } catch {
      console.error(JSON.stringify({ context: "supabase_session_refresh_failed" }));
    }
  }

  const ref = normalizeReferralCode(searchParams.get("ref"));
  const cookieBase = {
    path: "/",
    sameSite: "lax" as const,
    secure: request.nextUrl.protocol === "https:",
    maxAge: 60 * 60 * 24 * 90,
  };
  if (ref) {
    if (!request.cookies.get("kb_ref_first")) response.cookies.set("kb_ref_first", ref, cookieBase);
    response.cookies.set("kb_ref_latest", ref, cookieBase);
  }
  if (request.cookies.get("kb_mode")) response.cookies.set("kb_mode", "", { ...cookieBase, maxAge: 0 });
  if (pathname.startsWith("/admin") || pathname.includes("/agent")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|html)$).*)",
  ],
};
