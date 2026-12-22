"use server";

import { revalidatePath } from "next/cache";
import { session, refreshHabits } from "@/lib/mutations";
import { profileName, passwordSchema } from "@/lib/domain/validation";
import type { ActionResult } from "@/lib/result";

export async function updateProfile(form: FormData): Promise<ActionResult> {
  const name = profileName.safeParse(form.get("name"));
  if (!name.success) return { error: "needName" };
  const { db, user } = await session();
  if (!user) return { error: "auth" };
  const { data, error } = await db.from("profiles").update({ name: name.data })
    .eq("id", user.id).select("id").single();
  if (error || !data) return { error: "saveFail" };
  revalidatePath("/ajustes");
  return refreshHabits();
}

export async function resetStreaks(): Promise<ActionResult> {
  const { db, user } = await session();
  if (!user) return { error: "auth" };
  if (process.env.HABITS_PHASE3 !== "1") return { error: "removeFail" };
  const { error } = await db.rpc("reset_current_streaks");
  if (error) return { error: "removeFail" };
  return refreshHabits();
}

export async function setPassword(form: FormData): Promise<ActionResult> {
  const password = passwordSchema.safeParse(form.get("password"));
  if (!password.success) return { error: "passTooShort" };
  const { db, user } = await session();
  if (!user) return { error: "auth" };
  const { error, data } = await db.auth.updateUser({ password: password.data });
  if (error || data.user?.id !== user.id) return { error: "saveFail" };
  return { ok: true };
}

export async function deleteAccount(): Promise<ActionResult> {
  const { db, user } = await session();
  if (!user) return { error: "auth" };
  const { error } = await db.rpc("delete_my_account");
  if (error) return { error: "deleteFail" };
  const result = await db.auth.signOut({ scope: "local" });
  return result.error ? { error: "logout" } : { ok: true };
}
