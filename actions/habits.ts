"use server";

import { isISODate } from "@/lib/types";
import { session, refreshHabits } from "@/lib/mutations";
import { chainSchema, idSchema, parseHabit } from "@/lib/domain/validation";
import type { ActionResult } from "@/lib/result";

async function saveHabit(form: FormData, id?: string): Promise<ActionResult> {
  const parsed = parseHabit(form);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue.path[0] === "name") return { error: "needName" };
    return { error: issue.message === "needTarget" ? "needTarget" : "saveFail" };
  }
  const { db, user } = await session();
  if (!user) return { error: "auth" };
  const start = String(form.get("initial_day") ?? "");
  const step = Number(form.get("increment_by") ?? 1);
  if ((start && (!isISODate(start) || start < "1900-01-01")) ||
      !Number.isInteger(step) || step < 1 || step > 1000000) return { error:"saveFail" };
  const values = { ...parsed.data, ...(!id && start ? {initial_day:start} : {}),
    ...(form.has("increment_by") ? {increment_by:step} : {}) };
  if (values.target_count === 0 || values.counters.some(c => c.target_count === 0)) {
    if (process.env.HABITS_PHASE3 !== "1" || (await db.rpc("journal_enabled")).data !== true) return { error: "needTarget" };
  }
  if (values.category_id) {
    const category = await db.from("habit_categories").select("id")
      .eq("id", values.category_id).eq("user_id", user.id).single();
    if (category.error || !category.data) return { error: "needCategory" };
  }
  const seen = new Set(id ? [id] : []);
  let next = values.next_habit_id;
  while (next) {
    if (seen.has(next)) return { error: "cycle" };
    if (seen.size > 50) return { error: "saveFail" };
    seen.add(next);
    const link = await db.from("habits").select("next_habit_id")
      .eq("id", next).eq("user_id", user.id).eq("archived", false).single();
    if (link.error || !link.data) return { error: "saveFail" };
    next = link.data.next_habit_id;
  }
  const query = id
    ? db.from("habits").update(values).eq("id", id).eq("user_id", user.id)
    : db.from("habits").insert({ ...values, user_id: user.id });
  const { data, error } = await query.select("id").single();
  if (error || !data) return { error: error?.message.includes("cycle") ? "cycle" : "saveFail" };
  return refreshHabits();
}

export async function createHabit(form: FormData) {
  return saveHabit(form);
}

export async function updateHabit(id: string, form: FormData): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { error: "saveFail" };
  return saveHabit(form, id);
}

export async function deleteHabit(id: string): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { error: "removeFail" };
  const { db, user } = await session();
  if (!user) return { error: "auth" };
  // Keep entries and references reversible until export is available.
  const { data, error } = await db.from("habits").update({ archived:true, trashed_at:new Date().toISOString() })
    .eq("id", id).eq("user_id", user.id).select("id").single();
  if (error || !data) return { error: "removeFail" };
  return refreshHabits();
}

export async function archiveHabit(id: string, archived: boolean): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success || typeof archived !== "boolean") return { error: "saveFail" };
  const { db, user } = await session();
  if (!user) return { error: "auth" };
  const { data, error } = await db.from("habits").update(archived ? { archived } : { archived, trashed_at:null })
    .eq("id", id).eq("user_id", user.id).select("id").single();
  if (error || !data) return { error: "saveFail" };
  return refreshHabits();
}

export async function updateChainMetadata(id: string, name: string | null, time: string | null): Promise<ActionResult> {
  const parsed = chainSchema.safeParse({ chain_name: name, chain_time: time });
  if (!parsed.success || !idSchema.safeParse(id).success) return { error: "saveFail" };
  const { db, user } = await session();
  if (!user) return { error: "auth" };
  const { data, error } = await db.from("habits").update(parsed.data)
    .eq("id", id).eq("user_id", user.id).select("id").single();
  if (error || !data) return { error: "saveFail" };
  return refreshHabits();
}
