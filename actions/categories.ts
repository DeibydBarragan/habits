"use server";

import { session, refreshHabits } from "@/lib/mutations";
import { categorySchema, idSchema } from "@/lib/domain/validation";
import type { ActionResult } from "@/lib/result";

async function saveCategory(form: FormData, id?: string): Promise<ActionResult> {
  const parsed = categorySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].path[0] === "name" ? "needName" : "saveFail" };
  const { db, user } = await session();
  if (!user) return { error: "auth" };
  const query = id
    ? db.from("habit_categories").update(parsed.data).eq("id", id).eq("user_id", user.id)
    : db.from("habit_categories").insert({ user_id: user.id, ...parsed.data });
  const { data, error } = await query.select("id").single();
  if (error || !data) return { error: error?.code === "23505" ? "catExists" : "saveFail" };
  return refreshHabits();
}

export async function createCategory(form: FormData) {
  return saveCategory(form);
}

export async function updateCategory(id: string, form: FormData): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { error: "saveFail" };
  return saveCategory(form, id);
}

export async function deleteCategory(id: string): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { error: "removeFail" };
  const { db, user } = await session();
  if (!user) return { error: "auth" };
  const { data, error } = await db.from("habit_categories").delete()
    .eq("id", id).eq("user_id", user.id).select("id").single();
  if (error || !data) return { error: "removeFail" };
  return refreshHabits();
}
