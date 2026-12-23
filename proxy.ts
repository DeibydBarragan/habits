import type { Database } from "@/lib/supabase/database.types";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          const previous = supabaseResponse;
          supabaseResponse = NextResponse.next({ request });
          previous.cookies.getAll().forEach(cookie => supabaseResponse.cookies.set(cookie));
          supabaseResponse.headers.set("Cache-Control", "private, no-store");
          Object.entries(headers).forEach(([key, value]) => supabaseResponse.headers.set(key, value));
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { data: { user }, error } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const protectedPage = /^\/(hoy|habitos|informes|ajustes)(\/|$)/.test(path);
  const signedOut = !user && (!error || error.name === "AuthSessionMissingError" ||
    error.status === 401 || error.status === 403 || error.status === 400);
  // Actions authenticate independently. Let transient failures reach the route's retry UI.
  if (request.method === "GET") {
    const target = signedOut && protectedPage ? "/login"
      : user && (path === "/registro" || (path === "/login" && !request.nextUrl.searchParams.has("error"))) ? "/hoy"
      : null;
    if (target) {
      const redirect = NextResponse.redirect(new URL(target, request.url));
      supabaseResponse.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie));
      redirect.headers.set("Cache-Control", "private, no-store");
      return redirect;
    }
  }

  const vercelTz = request.headers.get("x-vercel-ip-timezone");
  if (!request.cookies.get("user-tz") && vercelTz) {
    supabaseResponse.cookies.set("user-tz", vercelTz, {
      path: "/",
      maxAge: 31536000,
      sameSite: "lax",
    });
  }

  return supabaseResponse;
}

export const config = {
  matcher: ["/((?!offline.html|agenda.js|sw.js|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
