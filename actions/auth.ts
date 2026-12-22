"use server";

import { z } from "zod";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { emailSchema, passwordSchema, profileName } from "@/lib/domain/validation";
import type { ActionResult } from "@/lib/result";

async function callback(flow: "signup" | "recovery" | "google") {
  // Keep the exact URL on the Supabase allow list. The hint only selects
  // error copy. A successful recovery is identified by the PKCE verifier.
  const url = new URL("/auth/callback", process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000");
  (await cookies()).set("auth-flow", flow, {
    path: "/auth/callback", httpOnly: true, sameSite: "lax", secure: url.protocol === "https:", maxAge: 3600,
  });
  return url.href;
}

type AccessResult = ActionResult | { pending: true; error?: never };

export async function signUp(form: FormData): Promise<AccessResult> {
  const email = emailSchema.safeParse(form.get("email"));
  const password = passwordSchema.safeParse(form.get("password"));
  const name = profileName.or(z.literal("")).safeParse(form.get("name") ?? "");
  if (!password.success) return { error: "passTooShort" };
  if (!email.success || !name.success) return { error: "accessFail" };
  const db = await createClient();
  const { data, error } = await db.auth.signUp({
    email: email.data, password: password.data,
    options: { data: { name: name.data || undefined }, emailRedirectTo: await callback("signup") },
  });
  if (error || !data.user) return { error: "accessFail" };
  return data.session ? { ok: true } : { pending: true };
}

export async function signIn(form: FormData): Promise<AccessResult> {
  const email = emailSchema.safeParse(form.get("email"));
  const password = form.get("password");
  if (!email.success || typeof password !== "string" || !password) return { error: "badCreds" };
  const db = await createClient();
  const { data, error } = await db.auth.signInWithPassword({ email: email.data, password });
  if (error?.code === "email_not_confirmed") return { pending: true };
  if (error || !data.session) return { error: error?.code === "invalid_credentials" ? "badCreds" : "accessFail" };
  return { ok: true };
}

export async function requestLink(email: string, flow: "signup" | "recovery"): Promise<ActionResult> {
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success || (flow !== "signup" && flow !== "recovery")) return { error: "accessFail" };
  const db = await createClient();
  const { error } = flow === "signup"
    ? await db.auth.resend({ type: "signup", email: parsed.data, options: { emailRedirectTo: await callback(flow) } })
    : await db.auth.resetPasswordForEmail(parsed.data, { redirectTo: await callback(flow) });
  return error ? { error: "accessFail" } : { ok: true };
}

export async function signInWithGoogle(): Promise<void> {
  const db = await createClient();
  const { data, error } = await db.auth.signInWithOAuth({
    provider: "google", options: { redirectTo: await callback("google") },
  });
  redirect(error || !data.url ? "/login?error=google" : data.url);
}

export async function signOut(): Promise<ActionResult> {
  const db = await createClient();
  const { error } = await db.auth.signOut({ scope: "local" });
  return error ? { error: "logout" } : { ok: true };
}
