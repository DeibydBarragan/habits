import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const flow = (await cookies()).get("auth-flow")?.value ?? params.get("flow");
  const code = params.get("code");
  const flowId = params.get("sb_flow_id");
  const recovery = flow === "recovery";
  const failure = flow === "google" ? "/login?error=google"
    : recovery ? "/login?mode=recovery&error=expired" : "/login?mode=signup&error=expired";
  let path = failure;
  if (code && !params.has("error") && !params.has("error_code")) {
    const db = await createClient();
    const { data, error } = await db.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (!error && data.session) {
      const reset = "redirectType" in data ? data.redirectType === "recovery" : recovery;
      path = reset ? "/auth/reset" : "/hoy";
    }
  }
  const response = NextResponse.redirect(new URL(path, process.env.NEXT_PUBLIC_SITE_URL || request.url));
  response.cookies.set("auth-flow", "", { path: "/auth/callback", maxAge: 0 });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
